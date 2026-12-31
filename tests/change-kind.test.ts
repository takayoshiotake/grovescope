import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changes, compareDocs } from '../src/storage.ts'
test('positions, text, mixed changes and rewiring are distinct', () => {
  const a = { id:'same', text:'hello', type:'text', x:0,y:0,width:120,height:80 }
  const b = { ...a, id:'b' }
  const e = { id:'same', fromNode:'same', toNode:'b' }
  const doc = { nodes:[a,b], edges:[e] }
  const next = { nodes:[{...a,x:90},{...b,text:'new',height:150}], edges:[{...e,toNode:'same'}] }
  assert.deepEqual(changes(doc,next).map(r => r.change), ['layout','both','content'])
  assert.deepEqual(compareDocs(doc,next), {added:0, removed:0, modified:3})
  assert.equal(changes(doc,{...doc,edges:[{...e,fromSide:'left'}]})[0].change,'layout')
  assert.deepEqual(changes(doc,{...doc,edges:[{toNode:'b',id:'same',fromNode:'same'}]}),[])
  assert.equal(changes(doc,{...doc,nodes:[{...a,extra:1},b]})[0].change,'content')
})
