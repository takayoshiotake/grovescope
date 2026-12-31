import type { Document } from './canvas/document.ts'
import { knowledge } from './knowledge.ts'
import { resolveLink } from './workspace.ts'

export function evidence(maps: Map<string, Document>, query: string) {
  const exact = [...maps.values()].some(d => d.nodes?.some(n => n.id === query))
  const results = []
  for (const [file, doc] of maps) {
    const result = knowledge(doc, query)
    if (!result.matches.length || (exact && !result.matches.some(n => n.id === query))) continue
    const ids = new Set(result.matches.map(n => n.id))
    const references = []
    for (const [source, map] of maps) {
      for (const n of map.nodes ?? []) for (const link of n.grovescope?.links ?? []) {
        const target = resolveLink(source, link.file)
        if (!(source === file && ids.has(n.id)) && !(target === file && ids.has(link.node))) continue
        const node = maps.get(target)?.nodes?.find(t => t.id === link.node)
        references.push({
          from: { file: source, id: n.id }, to: { file: target, id: link.node },
          source: n, target: node ?? null,
          status: node ? 'resolved' : maps.has(target) ? 'missing-node' : 'unloaded-canvas',
        })
      }
    }
    results.push({ file, ...result, references })
  }
  return results
}
