import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.ts'
import { insert, reparent, arrange } from '../src/editing.ts'
import { analyze } from '../src/work.ts'
test('reparent preserves attributes, detaches, rejects cycles', () => {
  const d = reparent(demo, 'imap', 'login')
  assert.equal(analyze(d).parent.get('imap'), 'login')
  assert.equal(d.edges!.find((e) => e.id === '2')!.toSide, 'left')
  assert.throws(() => reparent(d, 'mail', 'imap'), /循環/)
  assert.equal(analyze(reparent(d, 'imap')).parent.has('imap'), false)
})
test('split containment, move a selection only', () => {
  const { doc, n } = insert(
    demo,
    demo.edges!.find((e) => e.id === '1')!,
  )
  const m = analyze(doc)
  assert.equal(m.parent.get(n.id), 'mail')
  assert.equal(m.parent.get('login'), n.id)
  const d = arrange(demo, ['guide', 'server'])
  assert.deepEqual(d.nodes!.slice(0, 4), demo.nodes!.slice(0, 4))
})
