import type { Card, Document } from './canvas/document.ts'
import { kind, type Model, type Task } from './work.ts'
import { trace } from './impact.ts'

const ms = 86400000
export const day = (iso: string) => Date.parse(iso) / ms
export const iso = (day: number) => new Date(day * ms).toISOString().slice(0, 10)
export const scales = { 全体: 0, 日: 28, 週: 91, 月: 365, 四半期: 730, 年: 3652 }
export type Scale = keyof typeof scales
export const groups = ['階層', '担当者', 'マイルストーン', 'タグ', '開始日'] as const
export type Group = (typeof groups)[number]
export type Span = { start: number; end: number }
export function range(a?: string, b?: string): Span | undefined {
  if (!a && !b) return
  return { start: day(a || b!), end: day(b || a!) }
}
export function union(a?: Span, b?: Span) {
  return !a ? b : !b ? a : { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end) }
}
export function period(task: Task, mode: string, origin: number, dest: number) {
  const r = range(task.start, task.end)
  const delta = dest - origin
  let start = Math.min(origin, dest),
    end = Math.max(origin, dest)
  if (r) {
    if (mode === 'move') {
      start = r.start + delta
      end = r.end + delta
    }
    if (mode === 'start') {
      start = Math.min(r.end, r.start + delta)
      end = r.end
    }
    if (mode === 'end') {
      start = r.start
      end = Math.max(r.start, r.end + delta)
    }
  }
  if (task.isMilestone) start = end = r && mode === 'move' ? r.start + delta : dest
  if (start < day('0001-01-01') || end > day('9999-12-31')) throw Error('予定日が入力範囲外です')
  if (r && mode === 'move' && !task.isMilestone)
    return {
      ...task,
      start: task.start ? iso(start) : undefined,
      end: task.end ? iso(end) : undefined,
    }
  return { ...task, start: iso(start), end: iso(end) }
}
export function checkLinks(doc: Document, model: Model, id: string, ids: string[]) {
  const deps = new Set(ids),
    old = new Set(model.deps.get(id)?.map((n) => n.id))
  const downstream = trace(model.dependents, id)
  const edges = (doc.edges ?? []).filter(
    (e) => e.fromNode !== id || kind(e) !== 'depends_on' || deps.has(e.toNode),
  )
  for (const before of deps) {
    if (old.has(before)) continue
    if (id === before || downstream.has(before)) throw Error('循環する依存関係は追加できません')
    if (!model.byId.has(before)) throw Error('前提作業が見つかりません')
    edges.push({
      id: crypto.randomUUID(),
      fromNode: id,
      toNode: before,
      grovescope: { type: 'depends_on' },
    })
  }
  return edges
}
export type Row = {
  n: Card
  depth: number
  heading?: string
  branch: boolean
  plan?: Span
  actual?: Span
  summary?: Span
  progress: number
}
export function buildRows(model: Model, ids: Set<string>, group: Group, fold: Set<string>) {
  const items = new Map<string, Row>()
  let extent: Span | undefined
  for (const { n, depth } of [...model.rows].reverse()) {
    const task = ids.has(n.id) ? n.grovescope?.task : undefined
    const children = model.children.get(n.id)!.flatMap((c) => items.get(c.id) ?? [])
    if (!task && !children.length) continue
    let summary: Span | undefined
    for (const child of children) summary = union(summary, union(child.plan, child.summary))
    const plan = range(task?.start, task?.end),
      actual = range(task?.actualStart, task?.actualEnd)
    extent = union(extent, union(plan, actual))
    items.set(n.id, {
      n,
      depth,
      branch: !!children.length,
      summary,
      plan,
      actual,
      progress: Math.round(model.totals.get(n.id)!.progress),
    })
  }
  const rows: Row[] = []
  let skip = Infinity
  for (const { n, depth } of model.rows) {
    const item = items.get(n.id)
    if (!item) continue
    if (group === '階層') {
      if (depth > skip) continue
      skip = fold.has(n.id) ? depth : Infinity
      rows.push(item)
    } else if (ids.has(n.id) && n.grovescope?.task)
      rows.push({ ...item, depth: 0, branch: false, summary: undefined })
  }
  if (group !== '階層') {
    function key({ n }: Row) {
      const t = n.grovescope!.task!
      return (
        (group === '担当者'
          ? t.assignee
          : group === 'マイルストーン'
            ? t.milestone
            : group === 'タグ'
              ? n.grovescope?.tags?.join('・')
              : '') || '未設定'
      )
    }
    rows.sort(
      (a, b) =>
        key(a).localeCompare(key(b), 'ja', { numeric: true }) ||
        (a.plan?.start ?? Infinity) - (b.plan?.start ?? Infinity),
    )
    if (group !== '開始日') for (let i = 0; i < rows.length; i++) rows[i].heading = key(rows[i])
  }
  return { rows, extent }
}

// All positions use calendar days. UTC avoids DST offsets and local-midnight drift.
export function calendar(start: number, count: number, scale: Scale, width: number) {
  const unit =
    scale === '全体'
      ? count <= 35
        ? '日'
        : count <= 120
          ? '週'
          : count <= 400
            ? '月'
            : count <= 1096
              ? '四半期'
              : '年'
      : scale
  const cells: { x: number; width: number; label: string; major: string; weekend: boolean }[] = []
  let i = start
  const size = width / count
  while (i < start + count) {
    const d = new Date(i * ms),
      year = d.getUTCFullYear(),
      month = d.getUTCMonth() + 1
    let next = i + 1,
      label = String(d.getUTCDate()),
      major = year + '年 ' + month + '月'
    if (unit === '週') {
      next = i + 7 - ((d.getUTCDay() + 6) % 7)
      label = month + '/' + d.getUTCDate()
      major = year + '年'
    } else if (unit !== '日') {
      d.setUTCDate(1)
      major = year + '年'
      if (unit === '月') {
        d.setUTCMonth(month)
        label = month + '月'
      }
      if (unit === '四半期') {
        const q = Math.ceil(month / 3)
        d.setUTCMonth(q * 3)
        label = 'Q' + q
      }
      if (unit === '年') {
        const step = Math.max(1, Math.ceil(count / 365 / Math.max(1, Math.floor(width / 62))))
        d.setUTCFullYear(year + step, 0, 1)
        major = Math.floor(year / 10) * 10 + '年代'
        label = String(year)
      }
      next = d.getTime() / ms
    }
    const end = Math.min(next, start + count)
    cells.push({
      x: (i - start) * size,
      width: (end - i) * size,
      label,
      major,
      weekend: unit === '日' && [0, 6].includes(d.getUTCDay()),
    })
    i = end
  }
  return cells
}

// Inclusive UTC day numbers. Whole weeks keep the cost independent of span length.
export function workdays(start: number, end: number, holidays: string[], exceptions: string[]) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) return 0
  const weekday = (date:number) => ((date + 3) % 7 + 7) % 7 < 5
  const length = end - start + 1
  let days = Math.floor(length / 7) * 5
  for (let i = 0; i < length % 7; i++) if (weekday(start+i)) days++
  const off = new Set(holidays)
  for (const date of off) {
    const d = day(date)
    if (d >= start && d <= end && weekday(d)) days--
  }
  for (const date of new Set(exceptions)) {
    const d = day(date)
    if (d >= start && d <= end && (!weekday(d) || off.has(date))) days++
  }
  return days
}
