import { test } from 'node:test'
import assert from 'node:assert/strict'
import { duplicate, enclosed, read, remove, write } from '../src/canvas/document.ts'

const position = { x: -20, y: 30, width: 120, height: 90 }
const data = {
  custom: { version: 1 },
  nodes: [
    {
      ...position,
      id: 'g',
      type: 'group',
      width: 800,
      background: 'a.png',
      backgroundStyle: 'ratio',
    },
    { ...position, id: 'a', type: 'text', text: '# 見出し\n\n本文', other: [1, 2] },
    { ...position, id: 'b', type: 'file', file: 'guide.md', subpath: '#目次', color: '3' },
    { ...position, id: 'c', type: 'link', url: 'https://example.org', color: '#1122ff' },
  ],
  edges: [
    { id: 'a', fromNode: 'a', toNode: 'b', custom: { type: 'ref' } },
    { id: 'b', fromNode: 'c', toNode: 'a', fromEnd: 'arrow', toEnd: 'none', label: 'ref' },
  ],
}
const doc = read(JSON.stringify(data))
test('preserves order, extensions and omitted fields', () => {
  for (const obj of [{}, { edges: [] }, { nodes: [] }, data])
    assert.deepEqual(read(write(read(JSON.stringify(obj)))), obj)
})
test('rejects malformed documents', () => {
  for (const obj of [
    null,
    { nodes: [{}] },
    { nodes: [...data.nodes, data.nodes[0]] },
    { edges: data.edges },
    { nodes: [{ ...data.nodes[1], x: 1.2 }] },
    { ...data, edges: [...data.edges, data.edges[0]] },
  ])
    assert.throws(() => read(JSON.stringify(obj)))
})
test('deleting a node removes only incident edges', () => {
  assert.deepEqual(remove(doc, new Set(['b']), new Set()).edges, [data.edges[1]])
})
test('group membership follows bounds', () => {
  assert.equal(enclosed(doc.nodes![0], doc.nodes!).length, 3)
})
test('copies internal links using new ids', () => {
  const copy = duplicate(doc, new Set(['a', 'b']), 10)
  assert.equal(copy.edges.length, 1)
  assert.equal(copy.edges[0].fromNode, copy.nodes[0].id)
  assert.deepEqual(copy.edges[0].custom, { type: 'ref' })
  assert.notEqual(copy.nodes[0].id, 'a')
})
