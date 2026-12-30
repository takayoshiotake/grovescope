import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { read, write } from '../src/canvas/document.ts'
import { analyze } from '../src/work.ts'
import { checkCsv, record } from '../src/checks.ts'

const fixture = () => read(readFileSync('examples/release-check.canvas', 'utf8'))
test('failed attempt blocks join until retry, skipped counts and records survive reload', () => {
  const doc = fixture()
  const { byId } = analyze(doc)
  const a = byId.get('docs')!.grovescope!
  const b = byId.get('check')!.grovescope!
  const join = byId.get('gate')!
  const date = new Date('2026-12-30T10:00:00+09:00')
  a.task = record({ ...a.task, assignee: 'A' }, 'ng', '差し戻し', date)
  b.task = record(b.task!, 'skipped', '変更なし')
  assert.equal(analyze(doc).ready(join), false)
  const old = a.task
  a.task = record(old, 'ok', '再確認')
  assert.equal(old.checks?.length, 1)
  assert.equal(analyze(doc).ready(join), true)
  const task = analyze(read(write(doc))).byId.get('docs')!.grovescope!.task!
  assert.equal(task.assignee, 'A')
  assert.equal(task.checks?.[0].at, '2026-12-30T01:00:00.000Z')
  assert.deepEqual(
    task.checks?.map((c) => c.result),
    ['ng', 'ok'],
  )
  assert.equal(task.checks?.[1].note, '再確認')
})
test('CSV quotes multiline fields and neutralizes formula prefixes', () => {
  const n = fixture().nodes![0]
  n.grovescope = { title: ' =1+1', task: record({}, 'ok', 'a,"b"\nc') }
  const csv = checkCsv([n])
  assert.ok(csv.startsWith('\ufeff'))
  assert.ok(csv.includes("' =1+1"))
  assert.ok(csv.endsWith('"a,""b""\nc"\r\n'))
})
