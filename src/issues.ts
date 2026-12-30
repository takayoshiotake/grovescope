import type { Card } from './canvas/document.ts'
import type { Model } from './work.ts'

export const reasons = ['期限超過', '前回NG', '循環', '予定の重複', '依存待ち', '担当なし'] as const
export type Reason = (typeof reasons)[number]

export function localDate(date = new Date()) {
  const two = (n: number) => String(n).padStart(2, '0')
  return [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-')
}

export function issues(model: Model, cards: Card[], today: string) {
  const items = []
  for (const n of cards) {
    const task = n.grovescope?.task
    if (!task || task.status === 'completed') continue
    const flags: Reason[] = []
    const waiting = model.waiting(n)
    if (task.end && task.end < today) flags.push('期限超過')
    if (task.checks?.at(-1)?.result === 'ng') flags.push('前回NG')
    if (model.cycles.has(n.id)) flags.push('循環')
    const conflicts = waiting.flatMap((before) => {
      const end = before.grovescope?.task?.end
      if (!end || !task.start || end <= task.start || before.id === n.id) return []
      const days = (Date.parse(end) - Date.parse(task.start)) / 86400000
      return [{ before, end, days }]
    })
    if (conflicts.length) flags.push('予定の重複')
    if (waiting.length) flags.push('依存待ち')
    if (!task.assignee?.trim()) flags.push('担当なし')
    if (flags.length) items.push({ n, task, flags, waiting, conflicts })
  }
  return items.sort(
    (a, b) =>
      reasons.indexOf(a.flags[0]) - reasons.indexOf(b.flags[0]) ||
      (a.task.end ?? '9999-12-31').localeCompare(b.task.end ?? '9999-12-31'),
  )
}
