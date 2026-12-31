import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { read } from '../src/canvas/document.ts'
import { layerReferences } from '../src/canvas/references.ts'
import { layout } from '../src/work.ts'

for (const path of ['docs/library.canvas', 'brain/brain.canvas']) {
  test('reference layout is stable, directed and non-overlapping: ' + path, () => {
    const input = read(readFileSync(path, 'utf8'))
    const source = JSON.stringify(input)
    const result = layerReferences(input)
    assert.equal(JSON.stringify(input), source)
    assert.deepEqual(layerReferences(result), result)
    assert.deepEqual(result.nodes.map(({x,y,...rest}) => rest), input.nodes.map(({x,y,...rest}) => rest))
    assert.deepEqual(result.edges, input.edges.map(e => ({ ...e, fromSide: 'right', toSide: 'left' })))
    const byId = new Map(result.nodes.map(n => [n.id, n]))
    for (const edge of result.edges) {
      const a = byId.get(edge.fromNode), b = byId.get(edge.toNode)
      assert.ok(a.x + a.width < b.x)
    }
    for (const a of result.nodes) for (const b of result.nodes) {
      if (a === b) continue
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x ||
        a.y + a.height <= b.y || b.y + b.height <= a.y)
    }
    const height = doc => Math.max(...doc.nodes.map(n => n.y+n.height)) - Math.min(...doc.nodes.map(n => n.y))
    console.log(path, 'column height', height(layout(input)), 'layered height', height(result))
    assert.ok(height(result) < height(layout(input)))
  })
}

test('reject cycles, isolated cards, groups, locked nodes and mixed relations', () => {
  const doc = read(readFileSync('docs/library.canvas', 'utf8'))
  const e = doc.edges[0]
  assert.throws(() => layerReferences({...doc, edges:[...doc.edges,
    {...e, id:'reverse',fromNode:e.toNode,toNode:e.fromNode}]}), /循環/)
  assert.throws(() => layerReferences({...doc, edges:[e]}), /つながっていない/)
  for (const extra of [{type:'group'}, {grovescope:{locked:true}}])
    assert.throws(() => layerReferences({...doc, nodes:[{...doc.nodes[0], ...extra}, ...doc.nodes.slice(1)]}))
  assert.throws(() => layerReferences({...doc, edges:[{...e,grovescope:{type:'contains'}}]}))
})
