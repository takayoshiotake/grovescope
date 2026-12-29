import { impact } from './src/impact.ts'
import { readFileSync } from 'node:fs'
import { read } from './src/canvas/document.ts'
import { analyze, title, kind } from './src/work.ts'

function run() {
  const [cmd, file, filter] = process.argv.slice(2)
  if (!file || !['check', 'ready', 'context', 'rank', 'brief', 'impact'].includes(cmd))
    throw Error('node cli.ts check|ready|context|rank|brief|impact file.canvas [assignee|id]')
  const doc = read(readFileSync(file, 'utf8'))
  const g = analyze(doc)
  if (cmd === 'rank' || cmd === 'brief') {
    const work = g.rows.map(({ n }) => ({
      id: n.id,
      title: title(n),
      directDependents: g.dependents.get(n.id)?.length ?? 0,
      prerequisites: g.deps.get(n.id)?.map((p) => p.id),
      waiting: g.waiting(n).map((p) => p.id),
      ready: g.ready(n),
      cycle: g.cycles.has(n.id),
      tags: n.grovescope?.tags,
    }))
    work.sort((a, b) => b.directDependents - a.directDependents)
    console.log(
      JSON.stringify(
        cmd === 'rank'
          ? work
          : {
              work,
              relations: doc.edges?.map((e) => ({ from: e.fromNode, to: e.toNode, type: kind(e) })),
            },
        null,
        2,
      ),
    )
    return
  }
  const incident = new Map<string, NonNullable<typeof doc.edges>>()
  if (cmd === 'context')
    for (const e of doc.edges ?? [])
      for (const id of new Set([e.fromNode, e.toNode])) {
        if (!incident.has(id)) incident.set(id, [])
        incident.get(id)!.push(e)
      }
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
        edges: (incident.get(n.id) ?? []).map((e) => ({
          type: kind(e),
          from: e.fromNode,
          to: e.toNode,
          label: e.label,
        })),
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
