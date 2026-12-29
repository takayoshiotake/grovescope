import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alignBox } from '../src/snap.ts'
import { read, write } from '../src/canvas/document.ts'
const box = (x: number, y = 0) => ({ x, y, width: 100, height: 60 })
const on = { align: true, spacing: true, magnet: true }
test('six screen pixels at different zoom levels', () => {
  for (const z of [0.25, 0.5, 1, 2]) {
    const t = 6 / z
    assert.equal(alignBox(box(t), [box(0, 300)], [], z, on).result.x, 0)
    assert.equal(alignBox(box(t + 1), [box(0, 300)], [], z, on).result.x, t + 1)
  }
})
test('snap centers, equal gaps on either side and between', () => {
  assert.equal(alignBox(box(4), [{ ...box(-20, 300), width: 140 }], [], 1, on).result.x, 0)
  for (const x of [-130, 130, 260])
    assert.equal(alignBox(box(x + 4), [box(0), box(x === 130 ? 260 : 130)], [], 1, on).result.x, x)
})
test('resize keeps opposite edge and matches dimensions', () => {
  const a = alignBox({ ...box(305), width: 95 }, [box(0)], [], 1, on, { x: -1 })
  assert.deepEqual(a.result, box(300))
})
test('locked guides snap and round trip', () => {
  const guides = [{ axis: 'x' as const, position: 23, locked: true }]
  assert.equal(alignBox(box(18), [], guides, 1, on).result.x, 23)
  assert.deepEqual(read(write({ grovescope: { version: 1, guides } })).grovescope?.guides, guides)
})

test('grid wins over nearby guides and nodes, resize keeps the opposite edge', () => {
  const options = { ...on, snap: true, grid: 25 }
  assert.deepEqual(
    alignBox(box(-24, 28), [box(-23)], [{ axis: 'x', position: -24 }], 1, options).result,
    box(-25, 25),
  )
  const from = box(13, 7)
  const right = alignBox(from, [], [], 1, options, { x: 1, y: 1 }).result
  assert.deepEqual(right, { x: 13, y: 7, width: 112, height: 68 })
  const left = alignBox(from, [], [], 1, options, { x: -1 }).result
  assert.equal(left.x, 25)
  assert.equal(left.width, 88)
})
