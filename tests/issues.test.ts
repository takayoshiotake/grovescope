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
  const doc = read(readFileSync('public/release-check.canvas', 'utf8'))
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
