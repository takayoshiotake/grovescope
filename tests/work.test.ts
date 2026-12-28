import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { analyze, layout } from '../src/work.ts'
import { read, write } from '../src/canvas/document.ts'
const path = 'examples/grovescope.canvas'
const fixture = () => read(readFileSync(path, 'utf8'))
test('single parent and acyclic containment', () => {
  for (const fromNode of ['test', 'md']) {
    const d = fixture()
    d.edges!.push({
      id: 'new',
      fromNode,
      toNode: fromNode === 'md' ? 'app' : 'copy',
      grovescope: { type: 'contains' },
    })
    assert.throws(() => read(write(d)), /循環|親/)
  }
})
test('aggregate leaves only and wait for every dependency', () => {
  const d = fixture()
  const t = d.nodes![1].grovescope!.task!
  t.status = 'in_progress'
  t.progress = 50
  t.estimatedHours = 4
  t.actualHours = 3
  const g = analyze(d)
  assert.deepEqual(g.totals.get('app'), {
    estimate: 8,
    progress: 75,
    actual: 3,
    weight: 8,
    complete: false,
  })
  assert.equal(g.ready(g.byId.get('test')!), false)
  t.status = 'completed'
  assert.ok(analyze(d).ready(g.byId.get('test')!))
  assert.equal(g.totals.get('qa')!.estimate, 2)
})
test('dependency cycle is reported and excluded', () => {
  const d = fixture()
  d.edges!.push({
    id: 'new',
    fromNode: 'test',
    toNode: 'pages',
    grovescope: { type: 'depends_on' },
  })
  const g = analyze(d)
  assert.deepEqual(g.cycles, new Set(['test', 'pages']))
  assert.equal(g.ready(g.byId.get('test')!), false)
})
test('layout preserves data and identities', () => {
  const d = fixture(),
    next = read(write(layout(d)))
  assert.deepEqual(next.edges, d.edges)
  assert.deepEqual(
    next.nodes!.map(({ x, y, ...n }) => n),
    d.nodes!.map(({ x, y, ...n }) => n),
  )
})
test('invalid schedule rejected', () => {
  const d = fixture()
  d.nodes![1].grovescope!.task!.end = '2026-01-01'
  assert.throws(() => read(write(d)), /終了日/)
})
test('agent CLI selects only available tasks', () => {
  const out = JSON.parse(
    execFileSync(process.execPath, ['cli.ts', 'ready', path, 'Codex'], { encoding: 'utf8' }),
  )
  assert.deepEqual(
    out.map((x) => x.id),
    ['test'],
  )
})
import { decodeBackup } from '../src/storage.ts'
test('reject corrupt recovery data and preserve unknown nested properties', () => {
  assert.throws(() => decodeBackup('{"name":"x","doc":{"edges":[{}]}}'))
  const doc = fixture()
  doc.nodes![1].grovescope!.task!.external = { color: 123 }
  assert.deepEqual(decodeBackup(JSON.stringify({ name: 'x', doc })).doc, doc)
})
