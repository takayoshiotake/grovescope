import { Issues } from './Issues'
import { lastCheck } from './checks'
import { useState } from 'react'
import type { Card, Document } from './canvas/document'
import { workState, analyze, statuses, title, type Meta, type Task } from './work'
import { Preview } from './graph'

export const views = ['グラフ', '文書', 'アウトライン', 'WBS', 'カンバン', '要確認', '一覧', 'ガント', '俯瞰']
export function TaskFields({ task, change }: { task: Task; change: (v: Task) => void }) {
  return (
    <div className="ends">
      <label>
        状態
        <select
          value={task.status ?? 'todo'}
          onChange={(e) => change({ status: e.target.value as Task['status'] })}
        >
          {Object.entries(statuses).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          ['assignee', '担当者'],
          ['priority', '優先度'],
          ['milestone', 'マイルストーン'],
          ['start', '予定開始', 'date'],
          ['end', '予定終了', 'date'],
          ['actualStart', '実績開始', 'date'],
          ['actualEnd', '実績終了', 'date'],
          ['estimatedHours', '見積 (h)', 'number'],
          ['actualHours', '実績 (h)', 'number'],
          ['progress', '進捗 (%)', 'number'],
        ] as const
      ).map(([k, label, type]) => (
        <label key={k}>
          {label}
          <input
            type={type ?? 'text'}
            min={type === 'number' ? 0 : undefined}
            step="any"
            max={k === 'progress' ? 100 : undefined}
            value={task[k] ?? ''}
            onChange={(e) =>
              change({
                [k]: !e.target.value
                  ? undefined
                  : type === 'number'
                    ? Number(e.target.value)
                    : e.target.value,
              })
            }
          />
        </label>
      ))}
    </div>
  )
}
export function MetaFields({ n, update }: { n: Card; update: (m: Meta) => void }) {
  const m = n.grovescope ?? {}
  return (
    <>
      <label>
        タイトル
        <input
          value={m.title ?? ''}
          placeholder={title(n)}
          onChange={(e) => update({ title: e.target.value })}
        />
      </label>
      <label>
        タグ（カンマ区切り）
        <input
          key={n.id + JSON.stringify(m.tags)}
          defaultValue={m.tags?.join(', ')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
          }}
          onBlur={(e) => {
            if (e.target.value !== (m.tags?.join(', ') ?? ''))
              update({
                tags: [
                  ...new Set(
                    e.target.value
                      .split(/[,、，]/)
                      .map((x) => x.trim())
                      .filter(Boolean),
                  ),
                ],
              })
          }}
        />
      </label>
      <label className="tick">
        <input
          type="checkbox"
          checked={!!m.task}
          onChange={(e) => {
            if (e.target.checked || confirm('この作業の担当・工数・日程・実施履歴を削除しますか？'))
              update({ task: e.target.checked ? { status: 'todo' } : undefined })
          }}
        />
        作業として管理
      </label>
      {m.task && <TaskFields task={m.task} change={(v) => update({ task: { ...m.task, ...v } })} />}
    </>
  )
}
const day = (s: string) => Date.parse(s) / 86400000
export function Views({
  model,
  view,
  resultIds,
  filtering,
  open,
  update,
  modify,
  doc,
  documentId,
  editBody,
}: {
  model: ReturnType<typeof analyze>
  view: string
  resultIds: Set<string>
  filtering: boolean
  open: (n: Card) => void
  update: (n: Card, m: Meta) => void
  modify: (d: Document) => void
  doc: Document
  documentId?: string
  editBody: (n: Card) => void
}) {
  const [available, setAvailable] = useState(false)
  const [fold, setFold] = useState<string[]>([])
  const { rows, totals, ready, waiting, deps, parent, byId, children } = model
  const visible = rows.filter(({ n }) => resultIds.has(n.id))
  const tasks = visible.filter(({ n }) => n.grovescope?.task)
  const emptyMessage = filtering
    ? '検索条件に一致する項目がありません。検索語を変更してください。'
    : 'グラフでノードを追加してください。'
  if (!visible.length)
    return (
      <p className="notice" role="status">
        {emptyMessage}
      </p>
    )
  if (view === '要確認') return <Issues model={model} cards={tasks.map(({ n }) => n)} open={open} />
  if (!tasks.length && view === 'ガント')
    return (
      <p className="notice" role="status">
        {filtering ? emptyMessage : 'グラフで「作業として管理」をオンにすると予定を入力できます。'}
      </p>
    )
  const button = (n: Card) => (
    <button className="name" onClick={() => open(n)}>
      {title(n)}
    </button>
  )
  function state(n: Card) {
    const label = workState(model, n)
    return label === '待ち' ? '待ち · ' + waiting(n).map(title).join('、') : label
  }
  function status(n: Card, status: Task['status']) {
    update(n, { task: { ...n.grovescope?.task, status } })
  }
  const select = (n: Card) => (
    <select
      aria-label={title(n) + ' 状態'}
      value={n.grovescope?.task?.status ?? ''}
      onChange={(e) => status(n, e.target.value as Task['status'])}
    >
      {!n.grovescope?.task && <option value="">作業にする</option>}
      {Object.entries(statuses).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  )
  if (view === '文書')
    return (
      <div className="reader">
        {visible
          .filter(({ n }) => !documentId || n.id === documentId)
          .map(({ n }) => {
            const body = n.grovescope?.body ?? (n.type === 'text' ? n.text : '')
            const [first, ...rest] = body.split('\n')
            const shown =
              /^#{1,6}\s+/.test(first) && first.replace(/^#+\s+/, '') === title(n)
                ? rest.join('\n')
                : body
            return (
              <article key={n.id}>
                <div className="doc-head">
                  {button(n)}
                  <button onClick={() => editBody(n)}>編集</button>
                </div>
                {shown.trim() ? <Preview text={shown} /> : <small>本文なし</small>}
              </article>
            )
          })}
      </div>
    )
  if (view === 'カンバン')
    return (
      <>
        <label className="tick">
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => setAvailable(e.target.checked)}
          />
          着手可能のみ
        </label>
        {!tasks.length && (
          <p role="status">
            {filtering
              ? emptyMessage
              : 'グラフでノードを選び「作業として管理」をオンにしてください。'}
          </p>
        )}
        {available && !!tasks.length && !tasks.some(({ n }) => ready(n)) && (
          <p role="status">着手できる作業はありません。絞り込みを解除すると全件を確認できます。</p>
        )}
        <div className="lanes">
          {Object.entries(statuses).map(([k, label]) => {
            const list = tasks.filter(
              ({ n }) => (n.grovescope!.task!.status ?? 'todo') === k && (!available || ready(n)),
            )
            return (
              <section
                key={k}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const n = byId.get(e.dataTransfer.getData('application/x-grovescope'))
                  if (n?.grovescope?.task) status(n, k as Task['status'])
                }}
              >
                <b>
                  {label}　{list.length}
                </b>
                {list.map(({ n }) => (
                  <article
                    key={n.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('application/x-grovescope', n.id)}
                  >
                    {button(n)}
                    <small>
                      {n.grovescope?.task?.assignee}　{n.grovescope?.task?.end}
                    </small>
                    <div>{state(n)}</div>
                    {lastCheck(n) && <small>{lastCheck(n)}</small>}
                    {select(n)}
                  </article>
                ))}
              </section>
            )
          })}
        </div>
      </>
    )
  if (view === '俯瞰') {
    const root = new Map(rows.map((r) => [r.n.id, r.root]))
    const roots = new Set(visible.map((r) => r.root))
    return (
      <div className="forests">
        {rows
          .filter((r) => roots.has(r.n.id))
          .filter((r) => !r.depth)
          .map(({ n }) => {
            const targets = new Set(
              rows
                .filter((r) => r.root === n.id)
                .flatMap((r) => deps.get(r.n.id)!.map((d) => root.get(d.id)!))
                .filter((id) => id !== n.id),
            )
            return (
              <article key={n.id}>
                {button(n)}
                <p>
                  {rows.filter((r) => r.root === n.id).length} ノード
                  {totals.get(n.id)!.weight > 0 &&
                    ' · ' + Math.round(totals.get(n.id)!.progress) + '%'}
                </p>
                依存先　
                {[...targets].map((x) => (
                  <span key={x}>{button(byId.get(x)!)}</span>
                ))}
              </article>
            )
          })}
      </div>
    )
  }
  const dates = tasks
    .flatMap(({ n }) => [n.grovescope?.task?.start, n.grovescope?.task?.end])
    .filter((v): v is string => !!v)
    .sort()
  const start = day(dates[0]),
    span = day(dates.at(-1)!) - start + 1
  const gantt = view === 'ガント',
    outline = view === 'アウトライン'
  function reparent(n: Card, id: string) {
    const old = doc.edges?.find((e) => e.toNode === n.id && e.grovescope?.type === 'contains')
    const edges = doc.edges?.filter((e) => e !== old) ?? []
    if (id)
      edges.push(
        old
          ? { ...old, fromNode: id }
          : {
              id: crypto.randomUUID(),
              fromNode: id,
              toNode: n.id,
              grovescope: { type: 'contains' },
            },
      )
    modify({ ...doc, edges })
  }
  function shift(n: Card, step: number) {
    const nodes = [...doc.nodes!],
      i = nodes.indexOf(n)
    let j = i + step
    while (nodes[j] && parent.get(nodes[j].id) !== parent.get(n.id)) j += step
    if (nodes[j]) {
      ;[nodes[i], nodes[j]] = [nodes[j], nodes[i]]
      modify({ ...doc, nodes })
    }
  }
  return (
    <table aria-label={view}>
      <thead>
        <tr>
          <th>項目</th>
          {outline ? (
            <>
              <th>親</th>
              <th>順序</th>
            </>
          ) : gantt ? (
            <>
              <th>開始</th>
              <th>終了</th>
              <th className="timeline">
                {dates.length ? dates[0] + ' 〜 ' + dates.at(-1) : '予定日を指定'}
              </th>
              <th>依存先</th>
            </>
          ) : (
            <>
              <th>状態</th>
              <th>担当</th>
              <th>見積 h</th>
              <th>実績 h</th>
              <th>進捗</th>
              <th>期限</th>
              <th>着手条件</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {(gantt ? tasks : visible).map(({ n, no, depth }) => {
          let p = parent.get(n.id)
          while (p && view !== '一覧' && !gantt && !filtering) {
            if (fold.includes(p)) return null
            p = parent.get(p)
          }
          const t = n.grovescope?.task,
            a = totals.get(n.id)!,
            branch = !!children.get(n.id)!.length
          const input = (
            k: 'assignee' | 'start' | 'end' | 'estimatedHours' | 'actualHours' | 'progress',
            type: string,
          ) => (
            <input
              type={type}
              aria-label={
                title(n) +
                ' ' +
                {
                  assignee: '担当',
                  start: '開始',
                  end: '期限',
                  estimatedHours: '見積',
                  actualHours: '実績',
                  progress: '進捗',
                }[k]
              }
              min={type === 'number' ? 0 : undefined}
              value={t?.[k] ?? ''}
              onChange={(e) =>
                update(n, {
                  task: {
                    ...t,
                    [k]: e.target.value
                      ? type === 'number'
                        ? Number(e.target.value)
                        : e.target.value
                      : undefined,
                  },
                })
              }
            />
          )
          return (
            <tr key={n.id}>
              <td
                className="subject"
                style={{ paddingLeft: 12 + (gantt || view === '一覧' ? 0 : depth * 20) }}
              >
                {!gantt && view !== '一覧' && (
                  <>
                    {branch && (
                      <button
                        aria-label={title(n) + (fold.includes(n.id) ? 'を展開' : 'を折り畳む')}
                        onClick={() =>
                          setFold(
                            fold.includes(n.id) ? fold.filter((x) => x !== n.id) : [...fold, n.id],
                          )
                        }
                      >
                        {fold.includes(n.id) ? '▸' : '▾'}
                      </button>
                    )}
                    <span className="number">{no}</span>
                  </>
                )}
                {button(n)}
                <small>{n.grovescope?.tags?.join(' · ')}</small>
              </td>
              {outline ? (
                <>
                  <td data-label="親">
                    <select
                      aria-label={title(n) + ' 親'}
                      value={parent.get(n.id) ?? ''}
                      onChange={(e) => reparent(n, e.target.value)}
                    >
                      <option value="">ルート</option>
                      {rows
                        .filter((r) => r.n !== n)
                        .map((r) => (
                          <option key={r.n.id} value={r.n.id}>
                            {title(r.n)}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td data-label="順序">
                    <button onClick={() => shift(n, -1)}>↑</button>
                    <button onClick={() => shift(n, 1)}>↓</button>
                  </td>
                </>
              ) : gantt ? (
                <>
                  <td data-label="開始">{input('start', 'date')}</td>
                  <td data-label="終了">{input('end', 'date')}</td>
                  <td data-label="期間">
                    <div className="track">
                      {t?.start && t.end && (
                        <div
                          style={{
                            marginLeft: ((day(t.start) - start) * 100) / span + '%',
                            width: ((day(t.end) - day(t.start) + 1) * 100) / span + '%',
                          }}
                        />
                      )}
                    </div>
                  </td>
                  <td data-label="依存先">{deps.get(n.id)!.map(title).join('、')}</td>
                </>
              ) : (
                <>
                  <td data-label="状態">{select(n)}</td>
                  <td data-label="担当">{input('assignee', 'text')}</td>
                  <td data-label="見積 h">
                    {branch ? a.estimate : input('estimatedHours', 'number')}
                  </td>
                  <td data-label="実績 h">{branch ? a.actual : input('actualHours', 'number')}</td>
                  <td data-label="進捗">
                    {branch || t?.status === 'completed'
                      ? Math.round(a.progress) + '%'
                      : input('progress', 'number')}
                  </td>
                  <td data-label="期限">{input('end', 'date')}</td>
                  <td data-label="着手条件">
                    {workState(model, n) === '待ち'
                      ? waiting(n).map((d) => (
                          <button key={d.id} onClick={() => open(d)}>
                            待ち · {title(d)}
                          </button>
                        ))
                      : state(n)}
                  </td>
                </>
              )}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
