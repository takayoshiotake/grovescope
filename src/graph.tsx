import { memo } from 'react'
import { lastCheck } from './checks'
import { Asset, SourceFolder } from './Assets'
import { Styles, Tags } from './Tags'
import { type workSummary, title, kind, relations, statuses } from './work'
import {
  Handle,
  MarkerType,
  NodeResizer,
  Position,
  type Node,
  type NodeProps,
  type Edge,
} from '@xyflow/react'
import Markdown, { type Components } from 'react-markdown'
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

type Summary = ReturnType<typeof workSummary>
export type FlowCard = Node<
  { card: Card; work?: Summary; toggle?: () => void; sourceBase?: string; sourceDoc?: import('./canvas/document').Document },
  'card'
>
export function WorkCard({ n, info, toggle }: { n: Card; info: NonNullable<Summary>; toggle?: () => void }) {
  const name = title(n)
  return (
    <div className="work-card nowheel" data-status={info.status}>
      <div className="work-head">
        {toggle && (
          <input
            type="checkbox"
            className="task-check nodrag nopan"
            aria-label={name + ' 完了'}
            title={info.waiting || info.status}
            disabled={info.blocked}
            checked={n.grovescope?.task?.status === 'completed'}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            onChange={toggle}
          />
        )}
        <b title={name}>{name}</b>
        <span>{info.status}</span>
      </div>
      <div className="chips">
        {lastCheck(n) && <small>{lastCheck(n)}</small>}
        <Tags n={n} />
      </div>
      <progress max={100} value={info.progress} aria-label={name + ' 進捗'} />
      <div className="metrics">
        <b>{info.progress}%</b>{' '}
        <span>
          {info.aggregate ? '合計 ' : ''}実績 {+info.actual.toFixed(2)} / 見積{' '}
          {+info.estimate.toFixed(2)} h
        </span>
      </div>
      {info.waiting && <div className="wait-label">待ち · {info.waiting}</div>}
      {info.details && <div>{info.details}</div>}
    </div>
  )
}
const CardView = memo(function CardView({
  card: n, selected, work, toggle,
}: FlowCard['data'] & { selected: boolean }) {
  return (
    <>
      <NodeResizer
        minWidth={76}
        minHeight={48}
        isVisible={selected && !n.grovescope?.locked}
        color="#158160"
      />
      {sides.map((p) => (
        <Handle type="source" key={p} id={p} position={p} />
      ))}
      {work ? (
        <WorkCard n={n} info={work} toggle={toggle} />
      ) : n.type === 'group' ? (
        <strong className="group-title">{n.label || 'グループ'}</strong>
      ) : (
        <div className="body nowheel">
          <b className="summary">{title(n)}</b>
          {n.grovescope?.title && <b>{n.grovescope.title}</b>}
          <div className="chips">
            {n.grovescope?.task && <small>{statuses[n.grovescope.task.status ?? 'todo']}</small>}
            <Tags n={n} />
          </div>
          {n.type === 'text' &&
            (n.text ? <Preview text={n.text} /> : <span className="muted">テキスト</span>)}
          {n.type === 'file' && (
            <>
              <FileText size={18} />
              <div>
                <Asset path={n.file}>{n.file || 'ファイル'}</Asset>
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
})
function LayerCard(props: NodeProps<FlowCard>) {
  const ref = props.data.sourceDoc
  return ref ? (
    <Styles.Provider value={ref.tagStyles}>
      <SourceFolder.Provider value={props.data.sourceBase}><CardView {...props.data} selected={props.selected} /></SourceFolder.Provider>
    </Styles.Provider>
  ) : (
    <CardView {...props.data} selected={props.selected} />
  )
}
export const nodeTypes = { card: LayerCard }
export function cardView(n: Card, i: number, selected: boolean, work?: Summary, toggle?: () => void): FlowCard {
  return {
    id: n.id,
    type: 'card',
    position: { x: n.x, y: n.y },
    data: { card: n, work, toggle },
    selected,
    draggable: !n.grovescope?.locked,
    measured: { width: n.width, height: n.height },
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
  const relation = kind(e)
  const color = selected
    ? '#006348'
    : ink(
        e.color ??
          (relation === 'depends_on'
            ? '2'
            : relation === 'contains'
              ? '4'
              : relation
                ? '5'
                : undefined),
      )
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
    style: {
      strokeDasharray:
        relation === 'depends_on' ? '7 4' : relation === 'references' ? '2 4' : undefined,
      stroke: color,
      strokeWidth: selected ? 3 : 1.7,
    },
    label: [relation && relations[relation], e.label].filter(Boolean).join(' · '),
    labelStyle: { fontSize: 12, fill: '#344a41' },
    labelBgStyle: { fill: '#f5f7f5' },
  }
}

// A pointer-up may re-render the graph before click. Keep the same link elements.
const markdownComponents: Components = {
  img: ({ alt, src }) => (
    <Asset image path={typeof src === 'string' ? src : undefined}>
      {alt || '画像'}
    </Asset>
  ),
  a: ({ children, href }) => (
    <Asset path={href}>
      <u>{children}</u>
    </Asset>
  ),
}
const readingComponents: Components = {
  ...markdownComponents,
  p: ({ node, children }) => <p data-source-start={node?.position?.start.offset}>{children}</p>,
}
export function Preview({ text, reading = false }: { text: string; reading?: boolean }) {
  return <Markdown skipHtml components={reading ? readingComponents : markdownComponents}>{text}</Markdown>
}
