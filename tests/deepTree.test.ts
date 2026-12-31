import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../src/work.ts'

for (const size of [1000,10000]) test('deep containment '+size, () => {
  const nodes = Array.from({length:size}, (_,i) => ({
    id:String(i),type:'text' as const,text:String(i),x:0,y:0,width:100,height:60,
    grovescope:i === size-1 ? {task:{estimatedHours:7,status:'completed' as const}} : undefined,
  }))
  const edges = nodes.slice(1).map((n,i) => ({
    id:'e'+i,fromNode:String(i),toNode:n.id,grovescope:{type:'contains'}
  }))
  const start = performance.now()
  const result = analyze({nodes,edges})
  console.log('containment',size,Math.round(performance.now()-start),'ms')
  assert.equal(result.rows.length,size)
  assert.equal(result.rows.at(-1)?.depth,size-1)
  assert.equal(result.rows.at(-1)?.no.length,size*2-1)
  assert.equal(result.totals.get('0')?.estimate,7)
  assert.equal(result.totals.get('0')?.complete,true)
})
