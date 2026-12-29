import { useRef, useState } from 'react'
import type { Document, Card } from './canvas/document'
import { title } from './work'
import { CalendarDays } from 'lucide-react'
import { reschedule } from './portfolio'
export function Bulk({
  doc,
  list,
  apply,
}: {
  doc: Document
  list: Card[]
  apply: (d: Document) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const tasks = list.filter((n) => n.grovescope?.task)
  if (!tasks.length) return null
  return (
    <>
      <button
        title="作業を一括編集"
        onClick={() => {
          setError('')
          dialog.current?.showModal()
        }}
      >
        <CalendarDays />
      </button>
      <dialog className="settings" ref={dialog}>
        <b>一括編集 · {tasks.length} 件</b>
        <small>選択中、または絞り込みに一致する作業。空欄は変更しません。</small>
        <details>
          <summary>対象を確認</summary>
          {tasks.map((n) => (
            <div key={n.id}>
              {title(n)} · {n.grovescope?.task?.milestone}
            </div>
          ))}
        </details>
        <form
          className="stack-form"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            try {
              const next = reschedule(
                doc,
                new Set(tasks.map((n) => n.id)),
                String(f.get('owner')).trim(),
                String(f.get('mark')).trim(),
                Number(f.get('days')),
              )
              apply(next)
              dialog.current?.close()
              e.currentTarget.reset()
            } catch (e) {
              setError(String(e))
            }
          }}
        >
          <label>
            担当者
            <input name="owner" />
          </label>
          <label>
            マイルストーン
            <input name="mark" />
          </label>
          <label>
            予定を移動（日）
            <input
              type="number"
              name="days"
              min="-36500"
              max="36500"
              placeholder="例 7 または -3"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button type="button" onClick={() => dialog.current?.close()}>
              取消
            </button>
            <button className="save">一括適用</button>
          </div>
        </form>
      </dialog>
    </>
  )
}
