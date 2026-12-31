import type { Card, Document } from './document.ts'

// Only directed reference graphs have an unambiguous reading direction here.
export function canLayerReferences(doc: Document) {
  return !!doc.edges?.length && doc.edges.every(e =>
    e.grovescope?.type === 'references' && e.fromEnd !== 'arrow' && e.toEnd !== 'none'
  ) && !doc.nodes?.some(n => n.type === 'group' || n.grovescope?.locked)
}

export function layerReferences(doc: Document): Document {
  if (!canLayerReferences(doc)) throw Error('固定・グループのない有向参照図が対象です')
  const nodes = doc.nodes ?? []
  const index = new Map(nodes.map(n => [n.id, n]))
  const before = new Map(nodes.map(n => [n.id, [] as string[]]))
  const after = new Map(nodes.map(n => [n.id, [] as string[]]))
  for (const e of doc.edges!) {
    before.get(e.toNode)!.push(e.fromNode)
    after.get(e.fromNode)!.push(e.toNode)
  }
  const incoming = new Map(nodes.map(n => [n.id, before.get(n.id)!.length]))
  const rank = new Map(nodes.map(n => [n.id, 0]))
  const queue = nodes.filter(n => !incoming.get(n.id))
  // Longest path from a source. A cycle has no left-to-right ordering.
  for (const node of queue) {
    for (const id of after.get(node.id)!) {
      rank.set(id, Math.max(rank.get(id)!, rank.get(node.id)! + 1))
      const count = incoming.get(id)! - 1
      incoming.set(id, count)
      if (!count) queue.push(index.get(id)!)
    }
  }
  if (queue.length !== nodes.length) throw Error('参照が循環しているため配置を変更しませんでした')
  const columns: Card[][] = []
  const points = new Map<string, { x: number; y: number }>()
  let x = Infinity, top = Infinity
  for (const n of nodes) {
    if (!before.get(n.id)!.length && !after.get(n.id)!.length)
      throw Error('参照につながっていないノードがあります。配置は変更していません')
    const level = rank.get(n.id)!
    columns[level] ??= []
    columns[level].push(n)
    x = Math.min(x, n.x)
    top = Math.min(top, n.y)
  }
  for (const column of columns) {
    const centers = new Map<string, number>()
    for (const n of column) {
      const parents = before.get(n.id)!
      const sum = parents.reduce((total, id) =>
        total + points.get(id)!.y + index.get(id)!.height / 2, 0)
      centers.set(n.id, parents.length ? sum / parents.length : n.y)
    }
    column.sort((a, b) => centers.get(a.id)! - centers.get(b.id)! || a.y - b.y)
    let y = top, width = 0
    for (const n of column) {
      if (before.get(n.id)!.length)
        y = Math.max(y, Math.round(centers.get(n.id)! - n.height / 2))
      points.set(n.id, { x, y })
      y += n.height + 64
      width = Math.max(width, n.width)
    }
    x += width + 160
  }
  return {
    ...doc,
    nodes: nodes.map(n => ({ ...n, ...points.get(n.id)! })),
    edges: doc.edges!.map(e => ({ ...e, fromSide: 'right', toSide: 'left' })),
  }
}
