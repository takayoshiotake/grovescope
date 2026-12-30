import { useState, useEffect } from 'react'
import { issues, localDate, reasons, type Reason } from './issues'
import { title, type Model } from './work'
import type { Card } from './canvas/document'

export function Issues({
  model,
  cards,
  open,
}: {
  model: Model
  cards: Card[]
  open: (n: Card) => void
}) {
  const [reason, pick] = useState<Reason>()
  const [today, setToday] = useState(() => localDate())
  useEffect(() => {
    const timer = setInterval(() => setToday(localDate()), 60000)
    return () => clearInterval(timer)
  }, [])
  const items = issues(model, cards, today)
  const list = reason ? items.filter((i) => i.flags.includes(reason)) : items
  return (
    <section className="issues">
      <h2>要確認 · {list.length} 件</h2>
      <small>
        基準日 {today} · 未完了の作業を理由別に表示します。複数の理由に該当する場合があります。
      </small>
      <div className="issue-filters" role="group" aria-label="確認理由">
        <button aria-pressed={!reason} onClick={() => pick(undefined)}>
          すべて {items.length}
        </button>
        {reasons.map((r) => (
          <button key={r} aria-pressed={reason === r} onClick={() => pick(r)}>
            {r} {items.filter((i) => i.flags.includes(r)).length}
          </button>
        ))}
      </div>
      {!list.length && <p role="status">該当する作業はありません。</p>}
      {list.map(({ n, task, flags, waiting }) => (
        <article key={n.id}>
          <button className="name" onClick={() => open(n)}>
            {title(n)}
          </button>
          <div className="issue-flags">
            {flags.map((f) => (
              <b key={f} data-reason={f}>
                {f}
              </b>
            ))}
          </div>
          <small>
            {task.assignee?.trim() || '担当未定'} · {task.end ? '期限 ' + task.end : '期限未定'}
          </small>
          {flags.includes('前回NG') && task.checks?.at(-1)?.note && (
            <p>{task.checks.at(-1)?.note}</p>
          )}
          {waiting.length > 0 && (
            <div className="issue-filters">
              前提作業{' '}
              {waiting.map((p, i) => (
                <button key={i} onClick={() => open(p)}>
                  {title(p)}
                </button>
              ))}
            </div>
          )}
        </article>
      ))}
    </section>
  )
}
