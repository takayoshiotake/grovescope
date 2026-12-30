import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { read } from '../src/canvas/document.ts'
import { analyze } from '../src/work.ts'
import { record } from '../src/checks.ts'
import { issues, localDate } from '../src/issues.ts'

test('local due dates, overlapping issues and completed work', () => {
  const today = localDate(new Date(2026, 0, 1, 0, 1))
  assert.equal(today, '2026-01-01')
  const doc = read(readFileSync('examples/release-check.canvas', 'utf8'))
  const byId = analyze(doc).byId
  const docs = byId.get('docs')!.grovescope!
  docs.task = record({ end: '2025-12-31' }, 'ng', 'retry')
  byId.get('check')!.grovescope!.task = { end: today, assignee: 'A' }
  const items = issues(analyze(doc), doc.nodes!, today)
  assert.deepEqual(items[0].flags, ['期限超過', '前回NG', '担当なし'])
  assert.deepEqual(
    items
      .find((i) => i.n.id === 'gate')!
      .waiting.map((n) => n.id)
      .sort(),
    ['check', 'docs'],
  )
  assert.ok(!items.some((i) => ['how', 'scope', 'check'].includes(i.n.id)))
  docs.task.status = 'completed'
  assert.equal(issues(analyze(doc), [byId.get('docs')!], today).length, 0)
})

test('schedule warnings respect leap dates, same-day handoffs and missing dates', () => {
  const doc = read(readFileSync('examples/release-check.canvas', 'utf8'))
  const model = analyze(doc)
  const gate = model.byId.get('gate')!
  gate.grovescope!.task!.start = '2028-02-28'
  const check = model.byId.get('check')!.grovescope!.task!
  const docs = model.byId.get('docs')!.grovescope!.task!
  docs.end = '2028-02-28'
  const conflicts = () => issues(analyze(doc), [gate], '2028-01-01')[0].conflicts
  assert.deepEqual(conflicts(), [])
  check.end = '2028-03-01'
  const before = JSON.stringify(doc)
  assert.equal(conflicts()[0].days, 2)
  assert.equal(JSON.stringify(doc), before)
  check.status = 'completed'
  assert.deepEqual(conflicts(), [])
})
