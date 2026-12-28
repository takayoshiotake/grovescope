import type { Card } from './canvas/document.ts'
import type { Model } from './work.ts'

// Breadth-first traversal preserves the shortest distance at joins.
export function trace(index: Map<string, Card[]>, start: string) {
  const queue = [start],
    distance = new Map([[start, 0]])
  for (const id of queue) {
    for (const n of index.get(id) ?? []) {
      if (distance.has(n.id)) continue
      distance.set(n.id, distance.get(id)! + 1)
      queue.push(n.id)
    }
  }
  distance.delete(start)
  return distance
}
export function impact(model: Model, start: string) {
  const before = trace(model.deps, start),
    after = trace(model.dependents, start)
  const ids = new Set([start, ...before.keys(), ...after.keys()])
  return { before, after, ids }
}
