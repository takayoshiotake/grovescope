import {
  Handle,
  MarkerType,
  NodeResizer,
  Position,
  type Node,
  type NodeProps,
  type Edge,
} from '@xyflow/react'
import Markdown from 'react-markdown'
import { FileText, Link2 } from 'lucide-react'
import type { Card, Line, Side } from './canvas/document'

export const colors: Record<string, string> = {
  '1': '#cf5146',
  '2': '#d07a2c',
  '3': '#c4a327',
  '4': '#298565',
  '5': '#2589a1',
  '6': '#9364ce',
}
export const sides = Object.values(Position)
export const ink = (c?: string) => (c ? (colors[c] ?? c) : '#85948e')

export type FlowCard = Node<{ card: Card }, 'card'>
function CardView({ data, selected }: NodeProps<FlowCard>) {
  const n = data.card
  return (
    <>
      <NodeResizer minWidth={76} minHeight={48} isVisible={selected} color="#158160" />
      {sides.map((p) => (
        <Handle type="source" key={p} id={p} position={p} />
      ))}
      {n.type === 'group' ? (
        <strong className="group-title">{n.label || 'グループ'}</strong>
      ) : (
        <div className="body nowheel">
          {n.type === 'text' &&
            (n.text ? (
              <Markdown
                skipHtml
                components={{
                  img: ({ alt }) => <span>{alt || '画像'}</span>,
                  a: ({ children }) => <u>{children}</u>,
                }}
              >
                {n.text}
              </Markdown>
            ) : (
              <span className="muted">テキスト</span>
            ))}
          {n.type === 'file' && (
            <>
              <FileText size={18} />
              <div>
                {n.file || 'ファイル'}
                {n.subpath}
              </div>
            </>
          )}
          {n.type === 'link' && (
            <>
              <Link2 size={18} />
              <div>{n.url || 'リンク'}</div>
            </>
          )}
        </div>
      )}
    </>
  )
}
export const nodeTypes = { card: CardView }
export function cardView(n: Card, i: number, selected: boolean): FlowCard {
  return {
    id: n.id,
    type: 'card',
    position: { x: n.x, y: n.y },
    data: { card: n },
    selected,
    width: n.width,
    height: n.height,
    zIndex: i,
    className: n.type,
    style: { '--ink': ink(n.color) } as React.CSSProperties,
  }
}

function nearest(a: Card, b: Card): Side {
  const x = b.x + b.width / 2 - a.x - a.width / 2,
    y = b.y + b.height / 2 - a.y - a.height / 2
  return Math.abs(x) >= Math.abs(y) ? (x >= 0 ? 'right' : 'left') : y >= 0 ? 'bottom' : 'top'
}
export function lineView(e: Line, byId: Map<string, Card>, selected: boolean): Edge {
  const a = byId.get(e.fromNode)!,
    b = byId.get(e.toNode)!
  const color = selected ? '#006348' : ink(e.color)
  const arrow = { type: MarkerType.ArrowClosed, color, width: 16, height: 16 }
  return {
    id: e.id,
    source: e.fromNode,
    target: e.toNode,
    selected,
    sourceHandle: e.fromSide ?? nearest(a, b),
    targetHandle: e.toSide ?? nearest(b, a),
    markerStart: e.fromEnd === 'arrow' ? arrow : undefined,
    markerEnd: e.toEnd === 'none' ? undefined : arrow,
    style: { stroke: color, strokeWidth: selected ? 3 : 1.7 },
    label: e.label,
    labelStyle: { fontSize: 12, fill: '#344a41' },
    labelBgStyle: { fill: '#f5f7f5' },
  }
}
