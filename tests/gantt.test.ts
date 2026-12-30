import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { read, write } from '../src/canvas/document.ts'
import { analyze } from '../src/work.ts'
import {
  day,
  iso,
  calendar,
  scales,
  period,
  buildRows,
  checkLinks,
  type Scale,
} from '../src/ganttModel.ts'
const fixture = () => read(readFileSync('examples/gantt-plan.canvas', 'utf8'))

test('calendar aligns day, Monday, leap month, quarter and year boundaries', () => {
  const d = day('2028-02-28')
  assert.equal(iso(d + 2), '2028-03-01')
  assert.equal(calendar(d, 7, '週', 700).length, 1)
  assert.equal(calendar(d, 31, '月', 310)[0].width, 20)
  assert.equal(calendar(d, 7, '日', 700).filter((c) => c.weekend).length, 2)
  assert.equal(calendar(day('2027-12-30'), 10, '四半期', 700)[1].label, 'Q1')
  for (const k of Object.keys(scales) as Scale[]) {
    const ticks = calendar(d, scales[k] || 2500000, k, 1000)
    assert.ok(Math.abs(ticks.reduce((s, c) => s + c.width, 0) - 1000) < 0.01)
    assert.ok(ticks.length < 60)
  }
})
test('reverse drawing, resize clamping, partial dates, milestones and metadata', () => {
  const d = day('2028-02-28')
  const task = period({ actualHours: 2 }, 'draw', d + 2, d)
  assert.deepEqual(task, { actualHours: 2, start: '2028-02-28', end: '2028-03-01' })
  assert.equal(period(task, 'move', d, d + 1).start, '2028-02-29')
  assert.equal(period(task, 'start', d, d + 6).start, task.end)
  assert.equal(period(task, 'end', d, d - 8).end, task.start)
  assert.equal(period({ end: task.end }, 'move', d, d + 1).start, undefined)
  assert.equal(period({ isMilestone: true }, 'draw', d, d + 1).end, '2028-02-29')
})
test('filtered trees preserve context and folding does not shrink time extent', () => {
  const m = analyze(fixture()),
    ids = new Set(['bars', 'lines'])
  const all = buildRows(m, ids, '階層', new Set())
  assert.deepEqual(
    all.rows.map((r) => r.n.id),
    ['build', 'bars', 'lines'],
  )
  assert.equal(iso(all.rows[0].summary!.end), '2027-01-10')
  const folded = buildRows(m, ids, '階層', new Set(['build']))
  assert.equal(folded.rows.length, 1)
  assert.deepEqual(folded.extent, all.extent)
  assert.equal(buildRows(m, ids, '担当者', new Set()).rows.length, 2)
})
test('new links point to prerequisites, reject cycles and leave coordinates alone', () => {
  const doc = fixture(),
    m = analyze(doc),
    before = write(doc)
  assert.throws(() => checkLinks(doc, m, 'spec', ['test']), /循環/)
  const edges = checkLinks(doc, m, 'review', ['launch', 'spec', 'spec'])
  assert.equal(edges.length, doc.edges!.length + 1)
  assert.deepEqual(
    analyze({ ...doc, edges })
      .deps.get('review')!
      .map((n) => n.id),
    ['launch', 'spec'],
  )
  assert.equal(write(doc), before)
})
