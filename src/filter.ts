import type { Card, Document } from './canvas/document.ts'
import { title, type Model } from './work.ts'
export const blank = { tag: '', owner: '', status: '', ready: false }
export type Filter = typeof blank
export function matches(n: Card, q: string, f: Filter, m: Model) {
  const meta = n.grovescope,
    t = meta?.task
  if (f.tag && !meta?.tags?.includes(f.tag)) return false
  if (f.owner && t?.assignee !== f.owner) return false
  if (f.status && (!t || (t.status ?? 'todo') !== f.status)) return false
  if (f.ready && !m.ready(n)) return false
  if (!q.trim()) return true
  return [
    title(n),
    n.text,
    n.file,
    n.url,
    n.label,
    meta?.body,
    ...(meta?.tags ?? []),
    ...Object.values(t ?? {}),
  ]
    .filter((s) => typeof s === 'string' || typeof s === 'number')
    .join(' ')
    .toLowerCase()
    .includes(q.trim().toLowerCase())
}
export function changeTag(doc: Document, from: string, to: string): Document {
  return {
    ...doc,
    ...(doc.tagStyles
      ? {
          tagStyles: doc.tagStyles.flatMap((t) =>
            t.name !== from
              ? [t]
              : to && !doc.tagStyles?.some((x) => x.name === to)
                ? [{ ...t, name: to }]
                : [],
          ),
        }
      : {}),
    nodes: doc.nodes?.map((n) => {
      const tags = n.grovescope?.tags
      if (!tags?.includes(from)) return n
      const next = [...new Set(tags.map((t) => (t === from ? to : t)).filter(Boolean))]
      return { ...n, grovescope: { ...n.grovescope, tags: next } }
    }),
  }
}
