import { impact } from './src/impact.ts'
import { readFileSync } from 'node:fs'
import { read } from './src/canvas/document.ts'
import { analyze, title, kind } from './src/work.ts'

function run() {
  const [cmd, file, filter] = process.argv.slice(2)
  if (!file || !['check', 'ready', 'context', 'impact'].includes(cmd))
    throw Error('node cli.ts check|ready|context|impact file.canvas [assignee|id]')
  const doc = read(readFileSync(file, 'utf8'))
  const g = analyze(doc)
  if (cmd === 'impact') {
    if (!filter || !g.byId.has(filter)) throw Error('Specify a valid node ID')
    const scope = impact(g, filter)
    const list = (items: Map<string, number>) =>
      [...items].map(([id, distance]) => ({
        id,
        distance,
        title: title(g.byId.get(id)!),
        cycle: g.cycles.has(id),
      }))
    console.log(
      JSON.stringify(
        { id: filter, prerequisites: list(scope.before), dependents: list(scope.after) },
        null,
        2,
      ),
    )
    return
  }
  if (cmd === 'check') {
    console.log(JSON.stringify({ nodes: g.rows.length, cycles: [...g.cycles] }))
    if (g.cycles.size) process.exitCode = 2
    return
  }
  const items = g.rows.filter(({ n }) =>
    cmd === 'ready'
      ? g.ready(n) && (!filter || n.grovescope?.task?.assignee === filter)
      : !filter || n.id === filter,
  )
  if (cmd === 'context' && filter && !items.length) throw Error('Unknown node ID')
  console.log(
    JSON.stringify(
      items.map(({ n, no }) => ({
        id: n.id,
        no,
        title: title(n),
        node: n,
        parent: g.parent.get(n.id),
        ready: g.ready(n),
        waiting: g.waiting(n).map((x) => x.id),
        cycle: g.cycles.has(n.id),
        edges: doc.edges
          ?.filter((e) => e.fromNode === n.id || e.toNode === n.id)
          .map((e) => ({ type: kind(e), from: e.fromNode, to: e.toNode, label: e.label })),
      })),
      null,
      2,
    ),
  )
}
try {
  run()
} catch (e) {
  console.error(String(e))
  process.exitCode = 1
}
