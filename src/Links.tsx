import { resolveLink } from './workspace'
import { useState } from 'react'
import type { Card } from './canvas/document'
import type { Layer } from './Layers'
type Link = { file: string; node: string }
function label(n: Card) {
  return String(n.grovescope?.title || n.text || n.label || n.file || n.url || n.id).split('\n')[0]
}
export function Links({
  layers,
  active,
  card,
  save,
  jump,
  toggle,
}: {
  layers: Layer[]
  active: number
  card: Card
  save: (links: Link[]) => void
  toggle: (l: Layer) => void
  jump: (i: number, n: Card) => void
}) {
  const links = card.grovescope?.links ?? []
  const options = layers.filter((_, i) => i !== active)
  const [file, setFile] = useState('')
  const target = options.find((l) => l.name === file) ?? options[0]
  if (!target && !links.length) return null
  return (
    <details>
      <summary>別のCanvasを参照（{links.length}）</summary>
      {links.map((link, i) => {
        const layer = options.find((l) => l.name === resolveLink(layers[active].name, link.file))
        const n = layer?.doc.nodes?.find((x) => x.id === link.node)
        return (
          <p key={i}>
            {layer && n ? (
              <>
                <button onClick={() => toggle(layer)}>
                  {layer.opacity ? '重ね表示を解除' : '重ねて表示'}
                </button>
                <button onClick={() => jump(layers.indexOf(layer), n)}>
                  {link.file} / {label(n)}
                </button>
              </>
            ) : (
              <span>
                リンク切れ・未読込 {link.file} / {link.node}
              </span>
            )}
            <button onClick={() => save(links.filter((x) => x !== link))}>参照を解除</button>
          </p>
        )
      })}
      {target && (
        <>
          <select
            aria-label="参照ファイル"
            value={target.name}
            onChange={(e) => setFile(e.target.value)}
          >
            {options.map((l) => (
              <option key={l.name}>{l.name}</option>
            ))}
          </select>
          <select
            aria-label="参照ノードを追加"
            value=""
            onChange={(e) => save([...links, { file: resolveLink(layers[active].name, target.name.split('/').pop()!) === target.name
                ? target.name.split('/').pop()! : target.name, node: e.target.value }])}
          >
            <option disabled value="">
              参照ノードを追加
            </option>
            {target.doc.nodes?.map((n) => (
              <option
                key={n.id}
                value={n.id}
                disabled={links.some((l) => resolveLink(layers[active].name, l.file) === target.name && l.node === n.id)}
              >
                {label(n)} ({n.id})
              </option>
            ))}
          </select>
        </>
      )}
    </details>
  )
}
