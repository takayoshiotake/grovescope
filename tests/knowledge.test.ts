import { execFileSync } from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { read, write } from '../src/canvas/document.ts'
import { knowledge } from '../src/knowledge.ts'

test('return exactly one hop in either direction including cycles and preserve labels', () => {
  const nodes = ['a','b','c','d'].map((id, i) => ({
    id, type: 'text', x: i*200, y: 0, width: 180, height: 100, text: 'note '+id,
    grovescope: {tags: [i === 1 ? 'lesson' : 'principle']},
  }))
  const edges = [['a','b'],['b','c'],['c','b'],['c','d']].map(([fromNode,toNode],i) =>
    ({id: 'edge'+i, fromNode, toNode, label: 'example'}))
  const doc = read(JSON.stringify({nodes,edges}))
  const before = write(doc)
  const result = knowledge(doc, 'b')
  assert.deepEqual(result.matches, [nodes[1]])
  assert.deepEqual(result.context, [nodes[0],nodes[2]])
  assert.deepEqual(result.edges, edges.slice(0,3))
  assert.deepEqual(knowledge(doc, 'LESSON'), result)
  assert.deepEqual(knowledge(doc, 'unmatched'), {matches:[],context:[],edges:[]})
  assert.equal(write(doc), before)
})

test('a human edit is discoverable from the saved knowledge canvas', () => {
  const doc = read(readFileSync('brain/brain.canvas','utf8'))
  const node = doc.nodes?.find(n => n.type === 'text')
  assert.ok(node && node.type === 'text')
  node.text += '\n追記した判断条件'
  const updated = read(write(doc))
  assert.equal(knowledge(updated, '追記した判断条件').matches[0].id, node.id)
  assert.ok(updated.edges?.length)
})

test('the command reads the saved canvas and returns JSON for an exact ID', () => {
  const doc = read(readFileSync('brain/brain.canvas', 'utf8'))
  const list = JSON.parse(execFileSync(process.execPath, ['scripts/brain.ts'], { encoding: 'utf8' }))
  assert.deepEqual(list.map((item: {id: string}) => item.id), doc.nodes?.map(n => n.id))
  const id = list[0].id
  const result = execFileSync(process.execPath, ['scripts/brain.ts', id], { encoding: 'utf8' })
  assert.deepEqual(JSON.parse(result), knowledge(doc, id))
})
