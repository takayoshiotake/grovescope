import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { read, write } from '../src/canvas/document.ts'
import { reschedule } from '../src/portfolio.ts'
import { compareDocs } from '../src/storage.ts'
import { analyze } from '../src/work.ts'
import { impact } from '../src/impact.ts'
const file = 'examples/grovescope.canvas'
const original = read(readFileSync(file, 'utf8'))
test('shift selected tasks without converting notes', () => {
  const next = reschedule(original, new Set(['app', 'md']), 'A', 'v2', 7)
  assert.deepEqual(compareDocs(original, next), { added: 0, modified: 1, removed: 0 })
  assert.equal(next.nodes?.find((n) => n.id === 'md')?.grovescope?.task?.start, '2027-01-04')
  assert.deepEqual(read(write(original)), original)
})
test('brief and rank agree', () => {
  const run = (cmd: string) =>
    JSON.parse(execFileSync(process.execPath, ['cli.ts', cmd, file], { encoding: 'utf8' }))
  assert.deepEqual(run('brief').work, run('rank'))
  assert.equal(run('rank')[0].directDependents, 1)
})
test('5000 linked tasks', () => {
  const nodes = Array.from({ length: 5000 }, (_, i) => ({
    id: String(i),
    type: 'text',
    text: 'x',
    x: i,
    y: 0,
    width: 100,
    height: 100,
  }))
  const edges = nodes
    .slice(1)
    .map(({ id }, i) => ({
      id,
      fromNode: id,
      toNode: String(i),
      grovescope: { type: 'depends_on' },
    }))
  assert.equal(impact(analyze(read(JSON.stringify({ nodes, edges }))), '0').after.size, 4999)
})
