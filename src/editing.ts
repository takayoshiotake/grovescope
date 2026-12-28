import type { Card, Document, Line } from './canvas/document.ts'
import { enclosed } from './canvas/geometry.ts'
import { checkTree, kind, layout } from './work.ts'

export function reparent(doc: Document, child: string, parent?: string): Document {
  const edges = (doc.edges ?? []).slice()
  const at = edges.findIndex((e) => kind(e) === 'contains' && e.toNode === child)
  if (at !== -1) {
    if (parent === undefined) edges.splice(at, 1)
    else edges[at] = { ...edges[at], fromNode: parent }
  } else if (parent !== undefined)
    edges.push({
      id: crypto.randomUUID(),
      fromNode: parent,
      toNode: child,
      grovescope: { type: 'contains' },
    })
  checkTree(edges)
  return { ...doc, edges }
}
export function insert(doc: Document, line: Line) {
  const nodes = doc.nodes!
  const a = nodes.find((n) => n.id === line.fromNode)!,
    b = nodes.find((n) => n.id === line.toNode)!
  const n: Card = {
    id: crypto.randomUUID(),
    type: 'text',
    text: '',
    x: Math.round((a.x + b.x) / 2),
    y: Math.round((a.y + b.y) / 2),
    width: 236,
    height: 136,
  }
  while (
    nodes.some(
      (c) =>
        c.type !== 'group' &&
        n.x < c.x + c.width &&
        c.x < n.x + n.width &&
        n.y < c.y + c.height &&
        c.y < n.y + n.height,
    )
  )
    n.y += 160
  const edges = doc.edges!.map((e) =>
    e.id === line.id ? { ...e, toNode: n.id, toSide: undefined } : e,
  )
  edges.push({
    id: crypto.randomUUID(),
    fromNode: n.id,
    toNode: b.id,
    toSide: line.toSide,
    grovescope: { type: 'contains' },
  })
  return { n, doc: { ...doc, nodes: [...nodes, n], edges } }
}
export function arrange(doc: Document, ids: string[]) {
  const nodes = doc.nodes ?? [],
    selected = new Set(ids)
  for (const n of nodes)
    if (n.type === 'group' && selected.has(n.id))
      for (const child of enclosed(n, nodes)) selected.add(child.id)
  const picked = nodes.filter((n) => selected.has(n.id))
  if (!picked.length) return doc
  const edges = doc.edges?.filter((e) => selected.has(e.fromNode) && selected.has(e.toNode))
  const result = layout({ nodes: picked, edges }).nodes!
  const dx = Math.min(...picked.map((n) => n.x)) - Math.min(...result.map((n) => n.x))
  const dy = Math.min(...picked.map((n) => n.y)) - Math.min(...result.map((n) => n.y))
  const next = new Map(result.map((n) => [n.id, { ...n, x: n.x + dx, y: n.y + dy }]))
  const updated = nodes.map((n) => next.get(n.id) ?? n)
  for (const g of nodes.filter((n) => n.type === 'group')) {
    const before = enclosed(g, nodes).map((n) => n.id)
    const after = enclosed(next.get(g.id) ?? g, updated).map((n) => n.id)
    if (JSON.stringify(before) !== JSON.stringify(after))
      throw Error('枠の所属が変わります。グループ全体を選択してください。')
  }
  return { ...doc, nodes: updated }
}
