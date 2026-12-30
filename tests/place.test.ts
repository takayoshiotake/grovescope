import { test } from 'node:test'
import assert from 'node:assert/strict'
import { place } from '../src/place.ts'
test('equal gaps, anchor and lock', () => {
  const nodes = [0, 110, 400].map((x, i) => ({
    id: String(i),
    type: 'text' as const,
    text: '',
    x,
    y: 0,
    width: 100,
    height: 80,
    grovescope: { locked: i === 2 },
  }))
  const ids = nodes.map((n) => n.id)
  const run = (op: Parameters<typeof place>[2]) =>
    place({ nodes }, ids, op, () => new Set()).nodes!.map((n) => n.x)
  assert.deepEqual(run('横に均等'), [0, 200, 400])
  assert.deepEqual(run('右揃え'), [400, 400, 400])
  assert.deepEqual(run({ dx: 1, dy: 0 }), [1, 111, 400])
})
import { neighborhood } from '../src/neighborhood.ts'
test('limit expansion in cycles', () => {
  const edges = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, fromNode: id, toNode: 'bcda'[i] }))
  assert.equal(neighborhood(edges, 'a', 'all', 1).ids.size, 3)
  assert.equal(neighborhood(edges, 'a', 'all', 10).ids.size, 4)
})
