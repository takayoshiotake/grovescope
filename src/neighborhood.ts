import type { Line } from './canvas/document.ts'
import { kind } from './work.ts'
export function neighborhood(edges: Line[], center: string, relation: string, depth: number) {
  const index = new Map<string, string[]>()
  for (const e of edges) {
    if (relation !== 'all' && kind(e) !== relation) continue
    for (const [a, b] of [
      [e.fromNode, e.toNode],
      [e.toNode, e.fromNode],
    ]) {
      if (!index.has(a)) index.set(a, [])
      index.get(a)!.push(b)
    }
  }
  const ids = new Set([center])
  let frontier = [center]
  for (let d = 0; d < depth && frontier.length; d++) {
    const next: string[] = []
    for (const id of frontier)
      for (const n of index.get(id) ?? [])
        if (!ids.has(n)) {
          ids.add(n)
          next.push(n)
        }
    frontier = next
  }
  const lines = new Set(
    edges
      .filter(
        (e) =>
          (relation === 'all' || kind(e) === relation) && ids.has(e.fromNode) && ids.has(e.toNode),
      )
      .map((e) => e.id),
  )
  return { ids, lines }
}
