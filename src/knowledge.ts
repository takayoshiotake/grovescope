import type { Document } from './canvas/document.ts'
import { title } from './work.ts'

// Context includes incoming and outgoing edges, independent of layout and zoom.
export function knowledge(doc: Document, query = '') {
  const nodes = doc.nodes ?? []
  const term = query.trim().toLowerCase()
  const exact = nodes.find(n => n.id === query)
  const matches = exact ? [exact] : nodes.filter(n => {
    const fields = [n.id, title(n), n.grovescope?.body, ...(n.grovescope?.tags ?? [])]
    if (n.type === 'text') fields.push(n.text)
    if (n.type === 'file') fields.push(n.file)
    if (n.type === 'link') fields.push(n.url)
    return fields.some(value => value?.toLowerCase().includes(term))
  })
  const ids = new Set(matches.map(n => n.id))
  const neighbors = new Set<string>()
  const edges = (doc.edges ?? []).filter(edge => {
    if (!ids.has(edge.fromNode) && !ids.has(edge.toNode)) return false
    neighbors.add(edge.fromNode)
    neighbors.add(edge.toNode)
    return true
  })
  return {
    matches,
    context: nodes.filter(n => !ids.has(n.id) && neighbors.has(n.id)),
    edges,
  }
}
