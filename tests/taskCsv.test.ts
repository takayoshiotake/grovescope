import { test } from 'node:test'
import assert from 'node:assert/strict'
import { taskCsv, previewTasks } from '../src/taskCsv.ts'
import { read } from '../src/canvas/document.ts'

const base = read(JSON.stringify({
  nodes: ['A','B'].map((id,i) => ({ id,type:'text',text:'Task '+id,x:i*200,y:0,width:100,height:100,
    grovescope:{ extra:true, task:{ assignee:i ? ' a,"b"\nnext' : '=1+1', start:'2026-01-01', note:5 } } })),
  edges:[{id:'e',fromNode:'B',toNode:'A',grovescope:{type:'depends_on'}}],
  custom:'untouched',
}))
const csv = taskCsv(base)
test('task CSV preserves quotes, newlines, formula-like text, metadata and dependencies', () => {
  assert.ok(csv.includes("\"'=1+1\""))
  const same = previewTasks(base,csv)
  assert.deepEqual(same.next,base)
  assert.equal(same.changes.length,0)
  const changed = previewTasks(base,csv.replace("'=1+1","担当者"))
  assert.equal(changed.changes.length,1)
  assert.equal(changed.next.nodes?.[0].grovescope?.task?.assignee,'担当者')
  assert.equal(base.nodes?.[0].grovescope?.task?.assignee,'=1+1')
  assert.deepEqual(changed.next.edges,base.edges)
})
test('reject stale or malformed CSV without a partial update', () => {
  for (const value of [csv.replace('"B"','"A"'),csv.replace('"B"','"X"'),
    csv.replace('[""A""]','[]'),csv.replace('Task A','new A'),
    csv.replace('2026-01-01','2026-02-30'),csv.slice(0,csv.indexOf('"B"')),
    csv.trimEnd().slice(0,-1),csv.replace('id','wrong')]) assert.throws(() => previewTasks(base,value))
  assert.equal(taskCsv(base),csv)
})

test('milestones keep a single date', () => {
  const doc = read(JSON.stringify(base))
  const task = doc.nodes![0].grovescope!.task!
  task.isMilestone = true
  task.end = task.start
  assert.throws(() => previewTasks(doc,taskCsv(doc).replace('2026-01-01','2025-12-31')), /節目/)
})
