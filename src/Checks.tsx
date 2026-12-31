import { useRef } from 'react'
import type { Card } from './canvas/document'
import { title, type Task } from './work'
import { outcomes, record, type Result } from './checks'

export function Checks({
  card,
  enabled,
  save,
}: {
  card: Card
  enabled: boolean
  save: (task: Task) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const task = card.grovescope?.task
  if (!task) return null
  const log = task.checks ?? []
  return (
    <>
      <button onClick={() => dialog.current?.showModal()}>実施結果を記録（{log.length}）</button>
      <dialog className="settings checks" ref={dialog} aria-label="実施結果">
        <div className="row">
          <b>実施結果</b>
          <button onClick={() => dialog.current?.close()}>閉じる</button>
        </div>
        <strong>{title(card)}</strong>
        {enabled ? (
          <form
            className="stack-form"
            onSubmit={(e) => {
              e.preventDefault()
              const form = e.currentTarget
              const data = new FormData(form)
              save(record(task, data.get('result') as Result, String(data.get('note'))))
              form.reset()
              dialog.current?.close()
            }}
          >
            <label>
              判定
              <select name="result" required defaultValue="">
                <option value="" disabled>
                  選択してください
                </option>
                {Object.entries(outcomes).map(([k, v]) => (
                  <option value={k} key={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              実施メモ
              <textarea rows={3} name="note" />
            </label>
            <small>OK・対象外は完了、NG は進行中になります。</small>
            <button type="submit">結果を追加</button>
          </form>
        ) : (
          <p>末端の作業で、前提の完了と循環の解消を確認してから記録できます。</p>
        )}
        <b>実施履歴（{log.length}）</b>
        {log
          .slice()
          .reverse()
          .map((c, i) => (
            <article key={i}>
              <b>{outcomes[c.result]}</b>{' '}
              <time dateTime={c.at}>{new Date(c.at).toLocaleString()}</time>
              <div>{c.note}</div>
            </article>
          ))}
      </dialog>
    </>
  )
}
