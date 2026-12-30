import { useRef } from 'react'
import { useViewport, useReactFlow } from '@xyflow/react'
import { Ruler } from 'lucide-react'
import type { Guide, Axis } from './snap'
type Props = { guides: Guide[]; update: (a: Guide[], key?: string) => void }
function number(g: Guide, i: number, props: Props) {
  if (g.locked) return
  const v = prompt('座標を入力', String(g.position))
  if (v?.trim() && Number.isSafeInteger(Number(v)))
    props.update(props.guides.map((x, j) => (i === j ? { ...g, position: Number(v) } : x)))
}
export function GuideMenu(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    flow = useReactFlow()
  function add(axis: Axis) {
    const r = document.querySelector('.react-flow')!.getBoundingClientRect()
    const point = flow.screenToFlowPosition({ x: r.x + r.width / 2, y: r.y + r.height / 2 })
    props.update([...props.guides, { axis, position: Math.round(point[axis]) }])
  }
  return (
    <>
      <button title="ガイドライン" onClick={() => dialog.current?.showModal()}>
        <Ruler /> ガイドライン
      </button>
      <dialog className="settings" ref={dialog}>
        <div className="row">
          <b>ガイドライン</b>
          <button onClick={() => dialog.current?.close()}>完了</button>
        </div>
        <div className="row">
          <button onClick={() => add('x')}>＋ 垂直</button>
          <button onClick={() => add('y')}>＋ 水平</button>
        </div>
        <small>
          中央に追加。座標ボタンまたは線をダブルクリックして数値を指定。表示設定で非表示にできます。
        </small>
        {props.guides.map((g, i) => (
          <div className="row" key={i}>
            <button disabled={g.locked} onClick={() => number(g, i, props)}>
              {g.axis.toUpperCase()} {g.position}
            </button>
            <button
              aria-pressed={!!g.locked}
              onClick={() =>
                props.update(
                  props.guides.map((x, j) => (i === j ? { ...x, locked: !x.locked } : x)),
                )
              }
            >
              {g.locked ? '解除' : '固定'}
            </button>
            <button
              disabled={g.locked}
              onClick={() => props.update(props.guides.filter((_, j) => i !== j))}
            >
              削除
            </button>
          </div>
        ))}
      </dialog>
    </>
  )
}
export function GuideOverlay({ marks, ...props }: Props & { marks: Guide[] }) {
  const view = useViewport()
  const drag = useRef<{ index: number; offset: number } | null>(null)
  return (
    <div className="guide-plane">
      {[...props.guides, ...marks].map((g, i) => {
        const vertical = g.axis === 'x',
          pos = view[g.axis] + g.position * view.zoom,
          live = i >= props.guides.length
        const coord = (e: React.PointerEvent) => (vertical ? e.clientX : e.clientY)
        return (
          <div
            key={i}
            className={'guide nodrag nopan nowheel ' + g.axis + (live ? ' smart' : '')}
            style={{
              [vertical ? 'left' : 'top']: pos,
              pointerEvents: live || g.locked ? 'none' : 'auto',
            }}
            onDoubleClick={(e) => {
              e.stopPropagation()
              number(g, i, props)
            }}
            onPointerDown={(e) => {
              e.stopPropagation()
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { index: i, offset: coord(e) - pos }
            }}
            onLostPointerCapture={() => (drag.current = null)}
            onPointerMove={(e) => {
              const d = drag.current
              if (!d || d.index !== i || !e.currentTarget.hasPointerCapture(e.pointerId)) return
              const position = Math.round((coord(e) - d.offset - view[g.axis]) / view.zoom)
              if (position !== g.position)
                props.update(
                  props.guides.map((x, j) => (i === j ? { ...x, position } : x)),
                  'guide' + i,
                )
            }}
          />
        )
      })}
    </div>
  )
}
