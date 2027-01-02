import type { Document } from './canvas/document.ts'
import { parseCanvasJSON, validateCanvas } from './canvas/document.ts'
export const backupKey = 'grovescope.backup'
export function decodeBackup(value: string) {
  const data = parseCanvasJSON(value)
  if (!data || typeof data !== 'object' || !('name' in data) ||
      typeof data.name !== 'string' || !('doc' in data)) throw Error('Invalid backup')
  return { name: data.name, doc: validateCanvas(data.doc) }
}
export function backup(storage: Storage, name: string, doc: Document) {
  const next = JSON.stringify({ name, doc })
  storage.setItem(backupKey, next)
  return next
}

export const prefix = 'grovescope.snapshot.'
// Object key order is not a content change. Array order remains significant.
function signature(value: unknown) {
  return JSON.stringify(value, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item)
}

export function changes(a: Document, b: Document) {
  function index(doc: Document) {
    const result = new Map<string, {type: string; id: string; geometry: string; content: string}>()
    for (const {id, x, y, width, height, ...content} of doc.nodes ?? [])
      result.set('n'+id, { type:'node', id, geometry:signature([x,y,width,height]), content:signature(content) })
    for (const {id, fromSide, toSide, ...content} of doc.edges ?? [])
      result.set('e'+id, { type:'edge', id, geometry:signature([fromSide,toSide]), content:signature(content) })
    return result
  }
  const before = index(a), after = index(b)
  const rows = []
  for (const [key, {type, id, geometry, content}] of after) {
    const old = before.get(key)
    if (!old) rows.push({ type, id, change: 'added' })
    else if (old.content !== content || old.geometry !== geometry)
      rows.push({ type, id, change: old.content === content ? 'layout' :
        old.geometry === geometry ? 'content' : 'both' })
  }
  for (const [key, {type,id}] of before)
    if (!after.has(key)) rows.push({type, id, change:'removed'})
  return rows
}

export function compareDocs(a: Document, b: Document) {
  const rows = changes(a,b)
  const added = rows.filter(r => r.change === 'added').length
  const removed = rows.filter(r => r.change === 'removed').length
  return { added, removed, modified: rows.length - added - removed }
}
