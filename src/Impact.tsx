import { title, workState, type Model } from './work'
import type { Card } from './canvas/document'
import type { impact } from './impact'
export function Impact({
  model,
  scope,
  jump,
  only,
  toggle,
}: {
  model: Model
  scope: ReturnType<typeof impact>
  jump: (n: Card) => void
  only: boolean
  toggle: () => void
}) {
  if (scope.ids.size === 1) return <small>依存関係なし</small>
  function list(label: string, items: Map<string, number>) {
    if (!items.size) return null
    return (
      <div className="paths">
        <b>
          {label} · {items.size}
        </b>
        {[...items].map(([id, depth]) => {
          const n = model.byId.get(id)!
          return (
            <div className="path" key={id}>
              <small>{depth === 1 ? '直接' : depth + '段先'}</small>
              <button onClick={() => jump(n)}>→ {title(n)}</button>
              <small>{workState(model, n) || (model.totals.get(id)?.complete ? '完了' : '')}</small>
            </div>
          )
        })}
      </div>
    )
  }
  return (
    <div className="impact">
      <button className="focus-graph" aria-pressed={only} onClick={toggle}>
        {only ? '全体に戻す' : '依存関係だけ表示'}
      </button>
      {list('前提作業', scope.before)}
      {list('影響先', scope.after)}
    </div>
  )
}
