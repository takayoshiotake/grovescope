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
