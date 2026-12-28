import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyze } from '../src/work.ts'
import type { Document } from '../src/canvas/document.ts'
function network(arcs: string[]): Document {
  return {
    nodes: [...'ABCDE'].map((id) => ({
      id,
      type: 'text',
      text: id,
      width: 160,
      height: 90,
      x: 0,
      y: 0,
      grovescope: { task: { status: 'todo' } },
    })),
    edges: arcs.map((arc, i) => ({
      id: String(i),
      fromNode: arc[0],
      toNode: arc[1],
      grovescope: { type: 'depends_on' },
    })),
  }
}
test('overlapping cycles report every member regardless of traversal order', () => {
  const arcs = ['AB', 'BA', 'AC', 'CB', 'DA', 'BE']
  for (const order of [arcs, [...arcs].reverse()])
    assert.deepEqual(analyze(network(order)).cycles, new Set(['A', 'B', 'C']))
  assert.deepEqual(analyze(network(['AA', 'BD', 'BC', 'DC'])).cycles, new Set(['A']))
})

// Independent transitive closure oracle, including self-loops.
test('all 65,536 directed graphs on four nodes agree with reachability', () => {
  const names = 'ABCD'
  for (let mask = 0; mask < 65536; mask++) {
    const arcs: string[] = []
    const reach = Array.from({ length: 4 }, (_, i) =>
      Array.from({ length: 4 }, (_, j) => {
        const present = !!(mask & (1 << (4 * i + j)))
        if (present) arcs.push(names[i] + names[j])
        return present
      }),
    )
    const { cycles } = analyze(network(arcs))
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) reach[i][j] ||= reach[i][k] && reach[k][j]
    for (let i = 0; i < 4; i++) assert.equal(cycles.has(names[i]), reach[i][i], String(mask))
  }
})

import { impact } from '../src/impact.ts'
test('impact traverses converging paths once, ignores references and terminates cycles', () => {
  const doc = network(['AB', 'AC', 'BD', 'CD', 'DA', 'EB'])
  doc.edges!.push({ id: 'ref', fromNode: 'A', toNode: 'E', grovescope: { type: 'references' } })
  const scope = impact(analyze(doc), 'A')
  assert.deepEqual(
    [...scope.before],
    [
      ['B', 1],
      ['C', 1],
      ['D', 2],
    ],
  )
  assert.equal(scope.after.get('E'), 3)
  assert.ok(!scope.after.has('A'))
  assert.equal(scope.ids.size, 5)
})
import { execFileSync } from 'node:child_process'
test('impact CLI returns direct and indirect dependents across trees', () => {
  const result = JSON.parse(
    execFileSync(process.execPath, ['cli.ts', 'impact', 'examples/grovescope.canvas', 'md'], {
      encoding: 'utf8',
    }),
  )
  assert.deepEqual(
    result.dependents.map((n) => [n.id, n.distance]),
    [
      ['test', 1],
      ['pages', 2],
    ],
  )
  assert.deepEqual(result.prerequisites, [])
})
