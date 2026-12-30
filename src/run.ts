import type { Document } from './canvas/document.ts'

export function newRun(doc: Document, keepOwner: boolean, keepDates: boolean): Document {
  return {
    ...doc,
    nodes: doc.nodes?.map((n) => {
      if (!n.grovescope?.task) return n
      const task = { ...n.grovescope.task }
      task.status = 'todo'
      delete task.checks
      delete task.progress
      delete task.actualHours
      delete task.actualStart
      delete task.actualEnd
      if (!keepOwner) delete task.assignee
      if (!keepDates) {
        delete task.start
        delete task.end
      }
      return { ...n, grovescope: { ...n.grovescope, task } }
    }),
  }
}
