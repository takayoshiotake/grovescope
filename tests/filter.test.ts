import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../src/work.ts'
import { demo } from '../src/demo.ts'
import { blank, matches, changeTag } from '../src/filter.ts'
test('filter ANDs text with exact tag, owner and status without changing totals', () => {
  const m = analyze(demo)
  const f = { ...blank, tag: 'security', owner: 'Codex', status: 'todo', ready: true }
  const n = m.byId.get('login')!
  assert.ok(matches(n, 'oidc', f, m))
  assert.ok(!matches(n, 'oidc', { ...f, tag: 'sec' }, m))
  assert.ok(!matches(n, 'oidc', { ...f, status: 'completed' }, m))
  assert.equal(m.totals.get('mail')!.estimate, 8)
})
test('bulk tag operations deduplicate and preserve source', () => {
  const d = structuredClone(demo)
  const login = d.nodes!.find((n) => n.id === 'login')!
  login.grovescope!.tags = ['security', 'test']
  const merged = changeTag(d, 'security', 'test')
  assert.deepEqual(analyze(merged).byId.get('login')!.grovescope!.tags, ['test'])
  assert.deepEqual(analyze(changeTag(merged, 'test', '')).byId.get('login')!.grovescope!.tags, [])
  assert.equal(login.grovescope?.tags?.length, 2)
})
