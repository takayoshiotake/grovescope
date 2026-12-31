import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { Document, Card } from './canvas/document'
import { title, type Model, workState } from './work'
import { issues, localDate } from './issues'
import {
  day,
  iso,
  buildRows,
  calendar,
  scales,
  groups,
  period,
  checkLinks,
  type Scale,
  type Group,
  type Span,
} from './ganttModel'
import { GanttEdit } from './GanttEdit'
import { Holidays } from './Holidays'
import { exportGantt } from './ganttExport'
import './gantt.css'

const H = 54,
  head = 48
type Drag = {
  initialX: number
  i: number
  mode: string
  origin: number
  at: number
  x: number
  y: number
}
type Props = {
  doc: Document
  model: Model
  ids: Set<string>
  filtering: boolean
  modify: (doc: Document) => void
  open: (n: Card) => void
}

export function Gantt({ doc, model, ids, filtering, modify, open }: Props) {
  const [group, groupBy] = useState<Group>('階層'),
    [fold, collapse] = useState(new Set<string>())
  const [scale, zoom] = useState<Scale>('全体'),
    [anchor, go] = useState<number>()
  const [links, connect] = useState(true),
    [actual, compare] = useState(true),
    [line, showLine] = useState(false)
  const [edit, select] = useState<Card | 'new'>(),
    [error, report] = useState('')
  const [drag, setDrag] = useState<Drag>()
  const [wide, expand] = useState(false)
  useEffect(() => {
    function cancel(e: KeyboardEvent) {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (drag) setDrag(undefined)
      else expand(false)
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [!!drag])
  const [today, setToday] = useState(() => day(localDate()))
  const [size, setSize] = useState(980)
  const pane = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize(entry.contentRect.width))
    observer.observe(pane.current!)
    const timer = setInterval(() => setToday(day(localDate())), 60000)
    return () => {
      observer.disconnect()
      clearInterval(timer)
    }
  }, [])
  const { rows, extent } = useMemo(
    () => buildRows(model, ids, group, fold),
    [model, ids, group, fold],
  )
  const flags = useMemo(
    () =>
      new Map(issues(model, [...model.byId.values()], iso(today)).map((item) => [item.n.id, item])),
    [model, today],
  )
  const left = size < 600 ? 146 : size < 900 ? 205 : 270
  const width = Math.max(720, Math.floor(size - left))
  const height = H * rows.length
  const count =
    scales[scale] ||
    Math.min(
      day('9999-12-31') - day('0001-01-01') + 1,
      Math.max(21, extent ? extent.end - extent.start + 7 : 28),
    )
  const first = anchor ?? (extent?.start ?? today) - 3
  const start = Math.max(day('0001-01-01'), Math.min(first, day('9999-12-31') - count + 1))
  const unit = width / count
  const x = (d: number) => (d - start) * unit
  const working = new Set(doc.grovescope?.workingDates ?? [])
  const cells = calendar(start, count, scale, width)
  for (const [i,cell] of cells.entries()) {
    if (cell.weekend && working.has(iso(start+i))) cell.weekend = false
  }
  const clip = (r: Span) => ({ x: x(r.start), width: Math.max(3, (r.end - r.start + 1) * unit) })
  const visible = (r?: Span) => r && r.start < start + count && r.end >= start
  const index = new Map(rows.map(({ n }, i) => [n.id, i]))
  const daysOff = new Set(doc.grovescope?.holidays ?? [])
  const plans = rows.map((row) => row.plan ?? row.summary)
  const Y = (i: number) => i * H + 23
  const linksSvg =
    links &&
    rows.flatMap(({ n }, i) => {
      const r = plans[i]
      if (!r || !visible(r)) return []
      return model.deps.get(n.id)!.map((p) => {
        const j = index.get(p.id),
          a = j === undefined ? undefined : plans[j]
        if (j === undefined || !a || !visible(a) || j === i) return null
        const sx = p.grovescope?.task?.isMilestone ? x(a.start + 0.5) + 9 : x(a.end + 1),
          tx = n.grovescope?.task?.isMilestone ? x(r.start + 0.5) - 9 : x(r.start),
          sy = Y(j),
          ty = Y(i)
        const bad = flags.get(n.id)?.conflicts.some((c) => c.before === p) || model.cycles.has(n.id)
        const mid = sy + (i > j ? 23 : -20)
        const route =
          tx - sx > 24
            ? 'H ' + (sx + tx) / 2 + ' V ' + ty
            : 'h 9 V ' + mid + ' H ' + (tx - 10) + ' V ' + ty
        return (
          <path
            className="g-dependency"
            key={JSON.stringify([n.id, p.id])}
            d={'M ' + sx + ' ' + sy + ' ' + route + ' H ' + (tx - 1)}
            fill="none"
            stroke={bad ? '#d35438' : '#708791'}
            strokeWidth={1.4}
            markerEnd={bad ? 'url(#g-warn)' : 'url(#g-arrow)'}
          >
            <title>
              {title(p)} → {title(n)}
            </title>
          </path>
        )
      })
    })
  function point(e: PointerEvent<SVGSVGElement>) {
    const b = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top
    const at =
      drag && drag.mode !== 'draw'
        ? drag.origin + Math.round((x - drag.initialX) / unit)
        : start + Math.max(0, Math.min(count - 1, Math.floor(x / unit)))
    return { x, y, at }
  }
  function begin(e: PointerEvent<SVGSVGElement>) {
    if (
      e.button !== 0 ||
      !e.isPrimary ||
      (e.pointerType === 'touch' && !(e.target as SVGElement).dataset.mode)
    )
      return
    const pos = point(e),
      i = Math.floor(pos.y / H),
      row = rows[i]
    if (!row?.n.grovescope?.task || !ids.has(row.n.id)) return
    const mode = (e.target as SVGElement).dataset.mode || 'draw'
    if (mode === 'draw' && row.plan) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ i, mode, origin: pos.at, initialX: pos.x, ...pos })
    report('')
  }
  function finish(e: PointerEvent<SVGSVGElement>) {
    if (!drag) return
    setDrag(undefined)
    const { i, mode, origin } = drag,
      { at, y, x: px } = point(e)
    const n = rows[i]?.n
    if (!n?.grovescope?.task) return
    try {
      if (mode === 'link') {
        const target = rows[Math.floor(y / H)]?.n
        if (
          !target?.grovescope?.task ||
          !ids.has(target.id) ||
          target === n ||
          px < 0 ||
          px > width
        )
          return
        const before = model.deps.get(target.id)!.map((p) => p.id)
        if (before.includes(n.id)) return
        modify({ ...doc, edges: checkLinks(doc, model, target.id, [...before, n.id]) })
        return
      }
      if (at === origin && mode !== 'draw') {
        select(n)
        return
      }
      const task = period(n.grovescope.task, mode, origin, at)
      go(start)
      modify({
        ...doc,
        nodes: doc.nodes?.map((c) =>
          c === n ? { ...c, grovescope: { ...c.grovescope, task } } : c,
        ),
      })
    } catch (error) {
      report((error as Error).message)
    }
  }
  function page(date: number) {
    go(date)
    if (pane.current) pane.current.scrollLeft = 0
  }
  const preview =
    drag && rows[drag.i] && drag.mode !== 'link'
      ? (() => {
          try {
            const task = period(rows[drag.i].n.grovescope!.task!, drag.mode, drag.origin, drag.at)
            return { start: day(task.start || task.end!), end: day(task.end || task.start!) }
          } catch {
            return undefined
          }
        })()
      : undefined
  const labels = rows.map(({ n, heading, depth, progress }) => ({
    name: title(n),
    depth,
    sub: [
      heading || n.grovescope?.task?.assignee,
      progress + '%',
      flags
        .get(n.id)
        ?.flags.filter((f) => f !== '担当なし')
        .join('・'),
    ]
      .filter(Boolean)
      .join(' · '),
  }))
  function output(format: 'svg' | 'print' | 'png') {
    if (pane.current)
      exportGantt(pane.current, labels, width, H, head, format).catch((e) => report(String(e)))
  }
  return (
    <section className={wide ? 'gantt g-wide' : 'gantt'} aria-label="ガントチャート">
      <div className="g-tools">
        <button className="save" onClick={() => select('new')}>
          ＋ 作業
        </button>
        <select
          aria-label="ガントの並び順"
          value={group}
          onChange={(e) => groupBy(e.target.value as Group)}
        >
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
        <div className="g-segment">
          {(Object.keys(scales) as Scale[]).map((s) => (
            <button
              key={s}
              aria-pressed={scale === s}
              onClick={() => {
                zoom(s)
                page(s === '全体' ? (extent?.start ?? today) - 3 : start)
                if (s === '全体') go(undefined)
              }}
            >
              {s}
            </button>
          ))}
        </div>
        <button title="前の期間" onClick={() => page(start - count)}>
          ‹
        </button>
        <button onClick={() => page(today - Math.floor(count / 3))}>今日</button>
        <button title="次の期間" onClick={() => page(start + count)}>
          ›
        </button>
        <input
          type="date"
          aria-label="表示開始日"
          value={iso(start)}
          onChange={(e) => {
            if (e.target.value) page(day(e.target.value))
          }}
        />
        <span>〜 {iso(start + count - 1)}</span>
      </div>
      <div className="g-tools g-options">
        <label>
          <input type="checkbox" checked={links} onChange={(e) => connect(e.target.checked)} />
          依存線
        </label>
        <label>
          <input type="checkbox" checked={actual} onChange={(e) => compare(e.target.checked)} />
          実績
        </label>
        <label>
          <input type="checkbox" checked={line} onChange={(e) => showLine(e.target.checked)} />
          進捗線
        </label>
        {group === '階層' && (
          <button
            onClick={() =>
              collapse(
                fold.size ? new Set() : new Set(rows.filter((r) => r.branch).map((r) => r.n.id)),
              )
            }
          >
            {fold.size ? '全展開' : '全折りたたみ'}
          </button>
        )}
        <Holidays
          days={[...daysOff]}
          exceptions={[...working]}
          save={(holidays, workingDates) => modify({ ...doc, grovescope: {
            ...doc.grovescope, holidays, workingDates:workingDates.length ? workingDates : undefined
          } })}
        />
        <button aria-pressed={wide} onClick={() => expand(!wide)}>
          {wide ? '通常表示' : '拡大表示'}
        </button>
        <span className="g-space" />
        <button disabled={!rows.length} onClick={() => output('svg')}>
          SVG
        </button>
        <button disabled={!rows.length} onClick={() => output('png')}>
          PNG
        </button>
        <button disabled={!rows.length} onClick={() => output('print')}>
          印刷 / PDF
        </button>
      </div>
      {error && (
        <button role="alert" onClick={() => report('')}>
          {error} ×
        </button>
      )}
      {!rows.length && (
        <p role="status">
          {filtering
            ? '検索条件に一致する作業がありません。'
            : '「＋ 作業」で最初の予定を作成できます。'}
        </p>
      )}
      <div className="g-pane" ref={pane}>
        <div style={{ width: left + width }}>
          <div className="g-strip g-top">
            <div className="g-fixed g-corner" style={{ width: left }}>
              作業 · {rows.length} 行
            </div>
            <svg className="g-axis" width={width} height={head} fontSize={12} fill="currentColor">
              {cells.map((c, i) => {
                const major = cells[i - 1]?.major !== c.major
                return (
                  <g key={i}>
                    <line
                      x1={c.x}
                      x2={c.x}
                      y1={major ? 0 : 23}
                      y2={head}
                      stroke="#879e99"
                      opacity={0.4}
                    />
                    {major &&
                      (cells.slice(i + 1).find((a) => a.major !== c.major)?.x ?? width) - c.x >
                        63 && (
                        <text x={c.x + 6} y={16} fontWeight="600">
                          {c.major}
                        </text>
                      )}
                    {c.width > 15 && (
                      <text
                        x={c.x + c.width / 2}
                        textAnchor="middle"
                        y={39}
                        fill={c.weekend ? '#c05f43' : undefined}
                      >
                        {c.label}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          </div>
          <div className="g-strip">
            <div className="g-fixed" style={{ width: left }}>
              {rows.map(({ n, branch, depth, plan, summary }, i) => {
                const label = labels[i],
                  flag = flags.get(n.id)
                const warn = flag?.flags.some((f) => f !== '担当なし' && f !== '依存待ち')
                return (
                  <div
                    key={n.id}
                    className="g-entry"
                    style={{ height: H, paddingLeft: Math.min(left / 4, depth * 13) + 4 }}
                  >
                    {branch ? (
                      <button
                        aria-label={title(n) + (fold.has(n.id) ? 'を展開' : 'を折り畳む')}
                        onClick={() => {
                          const next = new Set(fold)
                          if (!next.delete(n.id)) next.add(n.id)
                          collapse(next)
                        }}
                      >
                        {fold.has(n.id) ? '▸' : '▾'}
                      </button>
                    ) : null}
                    <button
                      className="g-name"
                      aria-label={title(n) + ' を編集'}
                      title={[
                        title(n),
                        workState(model, n),
                        label.sub,
                        flag?.waiting.map(title).join('、'),
                      ].join(' ')}
                      onClick={() => (n.grovescope?.task ? select(n) : open(n))}
                    >
                      <b>{title(n)}</b>
                      <small className={warn ? 'g-warning' : ''}>{label.sub}</small>
                    </button>
                    {!visible(plan ?? summary) && (plan || summary) && (
                      <button title="予定へ移動" onClick={() => page((plan ?? summary)!.start - 2)}>
                        ↗
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            <svg
              className="g-plot"
              width={width}
              height={height}
              fontSize={12}
              fill="currentColor"
              onPointerDown={begin}
              onPointerMove={(e) => {
                if (drag && e.isPrimary) setDrag({ ...drag, ...point(e) })
              }}
              onPointerUp={finish}
              onPointerCancel={() => setDrag(undefined)}
              onLostPointerCapture={() => setDrag(undefined)}
            >
              <defs>
                {['#708791', '#d35438'].map((color, i) => (
                  <marker
                    key={color}
                    id={i ? 'g-warn' : 'g-arrow'}
                    markerWidth="6"
                    markerHeight="6"
                    refX="6"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0 0 L6 3 L0 6Z" fill={color} />
                  </marker>
                ))}
              </defs>
              {cells.map((c, i) => (
                <g key={i}>
                  {c.weekend && (
                    <rect x={c.x} width={c.width} height={height} fill="#879e99" opacity=".12" />
                  )}
                  <path d={'M ' + c.x + ' 0 v ' + height} stroke="#879e99" opacity=".2" />
                </g>
              ))}
              {[...daysOff].filter(d => !working.has(d)).map(
                (date) =>
                  day(date) >= start &&
                  day(date) < start + count && (
                    <rect
                      key={date}
                      x={x(day(date))}
                      width={Math.max(1, unit)}
                      height={height}
                      fill="#c6724b"
                      opacity={0.14}
                    >
                      <title>休日 {date}</title>
                    </rect>
                  ),
              )}
              {rows.map(({ n, plan, summary, actual: a, progress }, i) => {
                const y = Y(i),
                  t = n.grovescope?.task
                const r = drag?.i === i && preview ? preview : plan
                const bad = flags
                  .get(n.id)
                  ?.flags.some((f) => ['期限超過', '予定の重複', '循環', '前回NG'].includes(f))
                const color = bad ? '#c45332' : t?.status === 'completed' ? '#59776f' : '#158061'
                const bar = r && clip(r),
                  mid = r ? x(r.start + 0.5) : 0
                const detail = r
                  ? title(n) + ' · ' + iso(r.start) + ' 〜 ' + iso(r.end) + ' · ' + progress + '%'
                  : ''
                return (
                  <g key={n.id} data-row={n.id}>
                    <rect
                      x={0}
                      y={i * H}
                      width={width}
                      height={H}
                      fill="#879e99"
                      opacity={i % 2 ? 0.055 : 0.001}
                      style={{ cursor: !plan && t ? 'crosshair' : 'default' }}
                    />
                    <path d={'M0 ' + (i + 1) * H + ' h ' + width} stroke="#879e99" opacity=".25" />
                    {summary && visible(summary) && (
                      <path
                        d={
                          'M' +
                          x(summary.start) +
                          ' ' +
                          (y - 9) +
                          ' v-6 H' +
                          x(summary.end + 1) +
                          ' v6'
                        }
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                    )}
                    {!summary && !r && t && (
                      <text x="12" y={y + 5} opacity=".65" pointerEvents="none">
                        未設定
                      </text>
                    )}
                    {actual && a && visible(a) && (
                      <rect {...clip(a)} y={y + 13} height="6" rx="3" fill="#538bdd">
                        <title>
                          実績 {iso(a.start)} 〜 {iso(a.end)}
                        </title>
                      </rect>
                    )}
                    {r && bar && visible(r) && (
                      <g className="g-plan">
                        {t?.isMilestone ? (
                          <path
                            d={'M ' + mid + ' ' + (y - 9) + ' l9 9 -9 9 -9 -9Z'}
                            fill={color}
                            data-mode="move"
                          >
                            <title>{detail}</title>
                          </path>
                        ) : (
                          <>
                            <rect
                              {...bar}
                              y={y - 9}
                              height={18}
                              rx={4}
                              fill={color}
                              fillOpacity=".25"
                              stroke={color}
                              strokeDasharray={!t?.start || !t.end ? '3 2' : undefined}
                              data-mode="move"
                            >
                              <title>{detail}</title>
                            </rect>
                            <rect
                              x={bar.x}
                              y={y - 9}
                              height={18}
                              rx={3}
                              width={(bar.width * progress) / 100}
                              fill={color}
                              pointerEvents="none"
                            />
                            {bar.width > 16 &&
                              ['start', 'end'].map((k, j) => (
                                <rect
                                  key={k}
                                  data-mode={k}
                                  x={bar.x + (j ? bar.width - 6 : 0)}
                                  width={6}
                                  y={y - 9}
                                  height={18}
                                  fill={color}
                                  opacity=".55"
                                >
                                  <title>{j ? '終了日' : '開始日'}を調整</title>
                                </rect>
                              ))}
                          </>
                        )}
                        {links && (
                          <circle
                            data-mode="link"
                            cx={t?.isMilestone ? mid + 15 : bar.x + bar.width + 6}
                            cy={y}
                            r={4}
                            fill="white"
                            stroke={color}
                            strokeWidth={2}
                          >
                            <title>後続作業の行へドラッグ</title>
                          </circle>
                        )}
                      </g>
                    )}
                  </g>
                )
              })}
              <g pointerEvents="none">
                {linksSvg}
                {today >= start && today < start + count && (
                  <path
                    d={'M ' + x(today + 0.5) + ' 0 v ' + height}
                    stroke="#df7424"
                    strokeWidth={2}
                    strokeDasharray="5 3"
                  >
                    <title>今日</title>
                  </path>
                )}
                {line && (
                  <polyline
                    className="g-progress"
                    fill="none"
                    stroke="#a46ac7"
                    strokeWidth={2}
                    points={rows
                      .flatMap(({ plan: r, progress }, i) =>
                        r && visible(r)
                          ? [x(r.start + ((r.end - r.start + 1) * progress) / 100) + ',' + Y(i)]
                          : [],
                      )
                      .join(' ')}
                  />
                )}
                {drag?.mode === 'link' && (
                  <line
                    x1={x(plans[drag.i]!.end + 1)}
                    y1={Y(drag.i)}
                    x2={drag.x}
                    y2={drag.y}
                    stroke="#158061"
                    strokeWidth={2}
                  />
                )}
              </g>
            </svg>
          </div>
        </div>
      </div>
      <div className="g-foot" aria-live="polite">
        {preview
          ? iso(preview.start) + ' 〜 ' + iso(preview.end)
          : '予定はバー、進捗は塗り、実績は青線。空欄をドラッグして作成、両端で伸縮、○から後続へ接続。作業名で編集。'}
      </div>
      {edit && (
        <GanttEdit
          card={edit === 'new' ? undefined : edit}
          model={model}
          doc={doc}
          apply={modify}
          open={open}
          close={() => select(undefined)}
        />
      )}
    </section>
  )
}
