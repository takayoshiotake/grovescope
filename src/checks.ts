import type { Card } from './canvas/document.ts'
import { title, type Task } from './work.ts'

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

function quote(value: string) {
  const safe = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function checkCsv(cards: Card[]) {
  const rows = [['node_id', 'title', 'recorded_at', 'result', 'note']]
  for (const n of cards) {
    for (const c of n.grovescope?.task?.checks ?? []) {
      rows.push([n.id, title(n), c.at, c.result, c.note])
    }
  }
  return '\ufeff' + rows.map((row) => row.map(quote).join(',')).join('\r\n') + '\r\n'
}
