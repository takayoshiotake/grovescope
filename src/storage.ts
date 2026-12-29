import type { Document } from './canvas/document.ts'
import { read } from './canvas/document.ts'
export const backupKey = 'grovescope.backup'
export function decodeBackup(value: string) {
  const data = JSON.parse(value)
  if (typeof data.name !== 'string') throw Error('Invalid filename')
  return { name: data.name, doc: read(JSON.stringify(data.doc)) }
}
export function backup(storage: Storage, name: string, doc: Document) {
  const next = JSON.stringify({ name, doc })
  storage.setItem(backupKey, next)
}

export const prefix = 'grovescope.snapshot.'
export function compareDocs(a: Document, b: Document) {
  const index = (d: Document) =>
    new Map([
      ...(d.nodes ?? []).map((n) => ['n' + n.id, JSON.stringify(n)] as const),
      ...(d.edges ?? []).map((e) => ['e' + e.id, JSON.stringify(e)] as const),
    ])
  const before = index(a),
    after = index(b)
  return {
    added: [...after.keys()].filter((k) => !before.has(k)).length,
    removed: [...before.keys()].filter((k) => !after.has(k)).length,
    modified: [...after.keys()].filter((k) => before.has(k) && before.get(k) !== after.get(k))
      .length,
  }
}
