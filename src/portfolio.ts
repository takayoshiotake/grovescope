import { read, write, type Document } from './canvas/document.ts'
export function reschedule(
  doc: Document,
  ids: Set<string>,
  owner: string,
  mark: string,
  days: number,
) {
  function shift(date: string) {
    return new Date(Date.parse(date) + days * 86400000).toISOString().split('T')[0]
  }
  return read(
    write({
      ...doc,
      nodes: doc.nodes?.map((n) => {
        const t = n.grovescope?.task
        if (!t || !ids.has(n.id)) return n
        return {
          ...n,
          grovescope: {
            ...n.grovescope,
            task: {
              ...t,
              ...(owner && { assignee: owner }),
              ...(mark && { milestone: mark }),
              ...(days && t.start && { start: shift(t.start) }),
              ...(days && t.end && { end: shift(t.end) }),
            },
          },
        }
      }),
    }),
  )
}
