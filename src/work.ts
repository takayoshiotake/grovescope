import { z } from 'zod'
import type { Card, Document, Line } from './canvas/document.ts'

export const relations = {
  contains: '包含',
  depends_on: '依存',
  references: '参照',
  related_to: '関連',
}
export type Relation = keyof typeof relations
export const statuses = { todo: '未着手', in_progress: '進行中', completed: '完了' }
const date = z.iso.date().optional()
export const metadata = z.looseObject({
  title: z.string().optional(),
  body: z.string().optional(),
  tags: z.array(z.string()).optional(),
  task: z
    .looseObject({
      status: z.enum(['todo', 'in_progress', 'completed']).optional(),
      assignee: z.string().optional(),
      priority: z.string().optional(),
      milestone: z.string().optional(),
      start: date,
      end: date,
      actualStart: date,
      actualEnd: date,
      estimatedHours: z.number().nonnegative().optional(),
      actualHours: z.number().nonnegative().optional(),
      progress: z.number().min(0).max(100).optional(),
    })
    .refine(
      (t) =>
        (!t.start || !t.end || t.start <= t.end) &&
        (!t.actualStart || !t.actualEnd || t.actualStart <= t.actualEnd),
      '終了日は開始日以降にしてください',
    )
    .optional(),
})
export type Meta = z.infer<typeof metadata>
export type Task = NonNullable<Meta['task']>
export const title = (n: Card) =>
  n.grovescope?.title ||
  (n.type === 'text'
    ? n.text.split('\n')[0].replace(/^#+\s*/, '')
    : n.type === 'group'
      ? n.label
      : n.type === 'file'
        ? n.file
        : n.url) ||
  '無題'
export function kind(e: Line) {
  const k = e.grovescope?.type
  return k && Object.hasOwn(relations, k) ? (k as Relation) : undefined
}
export function checkTree(lines: Line[]) {
  const parent = new Map<string, string>()
  for (const e of lines)
    if (kind(e) === 'contains') {
      if (parent.has(e.toNode)) throw Error('親は1つだけ指定できます: ' + e.toNode)
      parent.set(e.toNode, e.fromNode)
    }
  const checked = new Set<string>()
  for (const id of parent.keys()) {
    let at: string | undefined = id
    const path = new Set<string>()
    while (at !== undefined && !checked.has(at)) {
      if (path.has(at)) throw Error('包含が循環しています: ' + at)
      path.add(at)
      at = parent.get(at)
    }
    for (const x of path) checked.add(x)
  }
  return parent
}
export function analyze(doc: Document) {
  const nodes = doc.nodes ?? [],
    lines = doc.edges ?? [],
    parent = checkTree(lines)
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const children = new Map(nodes.map((n) => [n.id, [] as Card[]]))
  const deps = new Map(nodes.map((n) => [n.id, [] as Card[]]))
  for (const n of nodes) {
    const p = parent.get(n.id)
    if (p !== undefined) children.get(p)!.push(n)
  }
  for (const e of lines)
    if (kind(e) === 'depends_on') deps.get(e.fromNode)!.push(byId.get(e.toNode)!)
  const cycles = new Set<string>(),
    done = new Set<string>(),
    stack: string[] = []
  function visit(n: Card) {
    if (done.has(n.id)) return
    const at = stack.indexOf(n.id)
    if (at >= 0) {
      stack.slice(at).forEach((x) => cycles.add(x))
      return
    }
    stack.push(n.id)
    deps.get(n.id)!.forEach(visit)
    stack.pop()
    done.add(n.id)
  }
  nodes.forEach(visit)
  const rows: { n: Card; no: string; depth: number; root: string }[] = []
  const totals = new Map<
    string,
    { estimate: number; actual: number; progress: number; weight: number; complete: boolean }
  >()
  function walk(
    n: Card,
    no: string,
    depth: number,
    root: string,
  ): { estimate: number; actual: number; progress: number; weight: number; complete: boolean } {
    rows.push({ n, no, depth, root })
    const t = n.grovescope?.task,
      estimate = t?.estimatedHours ?? 0
    const parts = children
      .get(n.id)!
      .map((child, i) => walk(child, no + '.' + (i + 1), depth + 1, root))
    const sum = (key: 'estimate' | 'actual' | 'weight'): number =>
      parts.reduce((a, x) => a + x[key], 0)
    const weight = parts.length ? sum('weight') : t ? estimate || 1 : 0
    const active = parts.filter((x) => x.weight > 0)
    const result = {
      weight,
      estimate: parts.length ? sum('estimate') : estimate,
      actual: parts.length ? sum('actual') : (t?.actualHours ?? 0),
      progress: parts.length
        ? parts.reduce((a, x) => a + x.weight * x.progress, 0) / (weight || 1)
        : t?.status === 'completed'
          ? 100
          : (t?.progress ?? 0),
      complete: active.length ? active.every((x) => x.complete) : t?.status === 'completed',
    }
    totals.set(n.id, result)
    return result
  }
  nodes.filter((n) => !parent.has(n.id)).forEach((n, i) => walk(n, String(i + 1), 0, n.id))
  const waiting = (n: Card) =>
    deps.get(n.id)!.filter((p) => !totals.get(p.id)!.complete || cycles.has(p.id))
  const ready = (n: Card) =>
    !!n.grovescope?.task &&
    (n.grovescope.task.status ?? 'todo') === 'todo' &&
    !cycles.has(n.id) &&
    !waiting(n).length
  return { byId, parent, children, deps, cycles, rows, totals, waiting, ready }
}
export function layout(doc: Document): Document {
  const { rows, children } = analyze(doc)
  const widths: number[] = [],
    left = [0]
  for (const { depth, n } of rows) widths[depth] = Math.max(widths[depth] ?? 0, n.width)
  widths.forEach((w, i) => left.push(left[i] + w + 100))
  let y = 0
  const positions = new Map<string, { x: number; y: number }>()
  for (const { depth, n } of rows) {
    if (!depth) y += 48
    positions.set(n.id, { x: left[depth], y })
    if (!children.get(n.id)!.length) y += n.height + 50
    else y += Math.max(0, n.height - 70)
  }
  return { ...doc, nodes: doc.nodes?.map((n) => ({ ...n, ...positions.get(n.id) })) }
}
