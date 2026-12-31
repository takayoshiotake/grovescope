import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { evidence } from '../src/evidence.ts'

function ask(query: string) {
  return JSON.parse(execFileSync(process.execPath, ['scripts/brain.ts', '--workspace', query], { encoding:'utf8' }))
}
test('where is the evidence for the reading order decision?', () => {
  const [answer] = ask('layout-reading-order')
  assert.equal(answer.file, 'brain/brain.canvas')
  assert.ok(answer.references.some(r => r.from.id === 'layout-reading-order' &&
    r.to.file === 'docs/library.canvas' && r.to.id === 'doc-design' && r.target.file === 'design.md'))
  assert.ok(answer.edges.some(e => e.fromNode === 'project-workspace' && e.toNode === 'layout-reading-order'))
})
test('which decision cites the UI guide?', () => {
  const [answer] = ask('doc-ui')
  assert.ok(answer.references.some(r => r.from.id === 'ui-toolbar' && r.to.id === 'doc-ui'))
})
test('what is the reconsideration condition for GitHub integration?', () => {
  const [answer] = ask('github')
  assert.ok(answer.context.some(n => n.id === 'service' && n.text.includes('保守担当')))
  assert.ok(answer.edges.some(e => e.toNode === 'service' && e.label === '再検討条件'))
})
test('same ID in two files is not merged, proximity is not a link, missing is not evidence', () => {
  const a = {id:'x',type:'text',text:'x',x:0,y:0,width:100,height:80}
  const doc = {nodes:[a,{...a,id:'neighbor',x:101}],edges:[]}
  const maps = new Map([['a/map.canvas',doc],['b/map.canvas',{nodes:[{...a,grovescope:{links:[
    {file:'map.canvas',node:'absent'}, {file:'elsewhere.canvas',node:'x'},
  ]}}]}]])
  const result = evidence(maps,'x')
  assert.equal(result.length,2)
  assert.deepEqual(result[0].context,[])
  assert.deepEqual(result[0].references,[])
  assert.deepEqual(result[1].references.map(r => r.status),['missing-node','unloaded-canvas'])
  assert.deepEqual(evidence(maps,'unrelated'),[])
})
