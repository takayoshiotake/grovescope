import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { analyze, layout } from '../src/work.ts'
import { demo } from '../src/demo.ts'
import { enclosed, read, write } from '../src/canvas/document.ts'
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

function members(doc: typeof demo, id: string) {
  const nodes = doc.nodes!
  return enclosed(
    nodes.find((n) => n.id === id)!,
    nodes,
  ).map((n) => n.id)
}
test('layout keeps the demo group intact across repeat and file round-trip', () => {
  const result = read(write(layout(demo)))
  assert.deepEqual(members(result, 'area'), ['mail', 'login', 'imap'])
  assert.deepEqual(result.edges, demo.edges)
  assert.deepEqual(
    result.nodes!.map((n) => n.id),
    demo.nodes!.map((n) => n.id),
  )
  assert.deepEqual(layout(result), result)
})
test('nested frames resize from inside out without capturing external nodes', () => {
  const doc = structuredClone(demo)
  doc.nodes!.push(
    { id: 'outer', type: 'group', x: -30, y: -50, width: 690, height: 500 },
    { id: 'empty', type: 'group', x: 1100, y: 0, width: 120, height: 100 },
  )
  doc.edges!.push({
    id: 'cross',
    fromNode: 'guide',
    toNode: 'mail',
    grovescope: { type: 'contains' },
  })
  const after = layout(doc)
  for (const id of ['outer', 'area', 'empty'])
    assert.deepEqual(members(after, id), members(doc, id))
  assert.deepEqual(after.edges, doc.edges)
  assert.deepEqual(layout(after), after)
})
test('ambiguous overlapping groups do not silently lose members', () => {
  const doc = structuredClone(demo)
  doc.nodes!.push({ id: 'overlap', type: 'group', x: 20, y: 100, width: 700, height: 290 })
  assert.throws(() => layout(doc), /重複/)
})
