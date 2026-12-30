import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { read, write } from '../src/canvas/document.ts'
import { newRun } from '../src/run.ts'

test('run copy resets only execution fields and respects ownership and dates', () => {
  const original = read(readFileSync('examples/release-check.canvas', 'utf8'))
  const task = original.nodes![0].grovescope!.task!
  const date = '2026-12-30'
  Object.assign(task, {
    progress: 90,
    actualHours: 3,
    estimatedHours: 4,
    actualStart: date,
    actualEnd: date,
    start: date,
    end: date,
    assignee: 'A',
    extension: true,
    checks: [{ at: '2026-12-30T00:00:00Z', result: 'ok', note: 'test' }],
  })
  const before = write(original)
  const copy = read(write(newRun(original, false, false)))
  assert.deepEqual(copy.nodes![0].grovescope!.task, {
    status: 'todo',
    estimatedHours: 4,
    extension: true,
  })
  assert.deepEqual(copy.edges, original.edges)
  assert.deepEqual(
    copy.nodes!.map((n) => n.id),
    original.nodes!.map((n) => n.id),
  )
  const kept = newRun(original, true, true).nodes![0].grovescope!.task!
  assert.equal(kept.start, date)
  assert.equal(kept.end, date)
  assert.equal(kept.assignee, 'A')
  assert.equal(write(original), before)
})
