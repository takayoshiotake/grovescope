import type { Card } from './canvas/document.ts'
import type { Task } from './work.ts'

export const outcomes = { ok: 'OK', ng: 'NG', skipped: '対象外' }
export type Result = keyof typeof outcomes

export function record(task: Task, result: Result, note: string, at = new Date()): Task {
  return {
    ...task,
    status: result === 'ng' ? 'in_progress' : 'completed',
    checks: [...(task.checks ?? []), { result, at: at.toISOString(), note: note.trim() }],
  }
}

export function lastCheck(n: Card) {
  const check = n.grovescope?.task?.checks?.at(-1)
  return check && '前回判定 ' + outcomes[check.result]
}
