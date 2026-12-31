import { useRef, useState, useEffect } from 'react'
import type { Card, Document } from './canvas/document'
import { title, type Task, type Model, metadata } from './work'
import { checkLinks, period, day, workdays } from './ganttModel'
import { TaskFields } from './TaskFields'
import { issues, localDate } from './issues'

export function GanttEdit({
  card,
  model,
  doc,
  apply,
  close,
  open,
}: {
  card?: Card
  model: Model
  doc: Document
  apply: (doc: Document) => void
  close: () => void
  open: (n: Card) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const [task, set] = useState<Task>(card?.grovescope?.task ?? { status: 'todo' })
  const [name, rename] = useState(card ? title(card) : '')
  const [deps, pick] = useState(
    () => new Set((card ? model.deps.get(card.id) : [])?.map((n) => n.id)),
  )
  const [parent, choose] = useState('')
  const [search, find] = useState('')
  const [error, report] = useState('')
  const rows = model.rows.filter(({ n }) => n !== card)
  const flags = card ? issues(model, [card], localDate())[0]?.flags : []
  const conflicts = [...deps]
    .flatMap((id) => {
      const n = model.byId.get(id)!
      const end = n.grovescope?.task?.end
      return end && task.start && end > task.start && !model.totals.get(id)?.complete
        ? [{ end, n }]
        : []
    })
    .sort((a, b) => b.end.localeCompare(a.end))
  const after = card ? (model.dependents.get(card.id) ?? []) : []
  return (
    <dialog className="settings gantt-edit" ref={ref} aria-label="作業の編集" onCancel={close}>
      <div className="row">
        <b>{card ? '作業を編集' : '作業を追加'}</b>
        {card && (
          <button
            onClick={() => {
              close()
              open(card)
            }}
          >
            グラフへ
          </button>
        )}
        <button onClick={close}>閉じる</button>
      </div>
      {flags?.length ? <small>保存前の確認事項 · {flags.join(' / ')}</small> : null}
      <form
        className="stack-form"
        onSubmit={(e) => {
          e.preventDefault()
          try {
            if (!name.trim()) throw Error('作業名を入力してください')
            if (task.isMilestone) {
              if (!task.start && !task.end) throw Error('節目の日付を指定してください')
              if (task.start && task.end && task.start !== task.end)
                throw Error('節目は開始と終了を同じ日にしてください')
            }
            const id = card?.id ?? crypto.randomUUID()
            const meta = {
              ...card?.grovescope,
              task: task.isMilestone
                ? { ...task, start: task.start || task.end, end: task.end || task.start }
                : task,
            }
            if (card && name !== title(card)) meta.title = name.trim()
            const check = metadata.safeParse(meta)
            if (!check.success) throw Error(check.error.issues[0].message)
            const edges = checkLinks(doc, model, id, [...deps])
            if (!card && parent)
              edges.push({
                id: crypto.randomUUID(),
                fromNode: parent,
                toNode: id,
                grovescope: { type: 'contains' },
              })
            const nodes = [...(doc.nodes ?? [])]
            if (card) nodes[nodes.indexOf(card)] = { ...card, grovescope: meta }
            else
              nodes.push({
                id,
                type: 'text',
                text: name.trim(),
                x: 0,
                y: nodes.length
                  ? nodes.reduce((y, n) => Math.max(y, n.y + n.height), -Infinity) + 48
                  : 0,
                width: 270,
                height: 160,
                grovescope: meta,
              })
            apply({ ...doc, nodes, edges })
            close()
          } catch (err) {
            report((err as Error).message)
          }
        }}
      >
        <label>
          作業名
          <input value={name} onChange={(e) => rename(e.target.value)} required />
        </label>
        {!card && (
          <label>
            親ノード
            <select value={parent} onChange={(e) => choose(e.target.value)}>
              <option value="">独立した作業</option>
              {rows.map(({ n, no }) => (
                <option key={n.id} value={n.id}>
                  {no} {title(n)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="tick">
          <input
            type="checkbox"
            checked={!!task.isMilestone}
            onChange={(e) => set({ ...task, isMilestone: e.target.checked })}
          />
          節目として表示（◆）
        </label>
        <TaskFields task={task} change={(v) => set({ ...task, ...v })} />
        {task.start && task.end && day(task.end) >= day(task.start) && (
          <small>暦日 {day(task.end) - day(task.start) + 1} 日 · 稼働日 {workdays(
            day(task.start), day(task.end), doc.grovescope?.holidays ?? [], doc.grovescope?.workingDates ?? []
          )} 日（両端を含む）</small>
        )}
        {conflicts.length > 0 && (
          <div className="g-conflict" role="status">
            {conflicts.map(({ n, end }) => (
              <div key={n.id}>
                {title(n)} の終了予定 {end} より {day(end) - day(task.start!)} 日早く開始します。
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                try {
                  set(period(task, 'move', day(task.start!), day(conflicts[0].end)))
                } catch (e) {
                  report(String(e))
                }
              }}
            >
              期間を保って {conflicts[0].end} 開始に変更
            </button>
          </div>
        )}
        {after.length > 0 && (
          <small>
            後続（自動変更なし） ·{' '}
            {after.map((n) => title(n) + ' ' + (n.grovescope?.task?.start || '未設定')).join('、')}
          </small>
        )}
        <details>
          <summary>前提作業 · {deps.size} 件</summary>
          <input
            type="search"
            placeholder="作業名で検索"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          <div className="gantt-choices">
            {rows
              .filter(
                ({ n }) => (n.grovescope?.task || deps.has(n.id)) && title(n).includes(search),
              )
              .map(({ n, no }) => (
                <label key={n.id} className="tick">
                  <input
                    type="checkbox"
                    checked={deps.has(n.id)}
                    onChange={(e) => {
                      const next = new Set(deps)
                      if (e.target.checked) next.add(n.id)
                      else next.delete(n.id)
                      pick(next)
                    }}
                  />
                  {no} {title(n)}
                </label>
              ))}
          </div>
        </details>
        {error && <p role="alert">{error}</p>}
        <button className="save">予定を反映</button>
      </form>
    </dialog>
  )
}
