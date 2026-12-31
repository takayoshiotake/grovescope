import { enclosed } from './canvas/geometry.ts'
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
  links: z.array(z.looseObject({ file: z.string(), node: z.string() })).optional(),
  locked: z.boolean().optional(),
  title: z.string().optional(),
  body: z.string().optional(),
  tags: z.array(z.string()).optional(),
  task: z
    .looseObject({
      checks: z
        .array(
          z.looseObject({
            result: z.enum(['ok', 'ng', 'skipped']),
            at: z.iso.datetime({ offset: true }),
            note: z.string(),
          }),
        )
        .optional(),
      status: z.enum(['todo', 'in_progress', 'completed']).optional(),
      assignee: z.string().optional(),
      priority: z.string().optional(),
      milestone: z.string().optional(),
      isMilestone: z.boolean().optional(),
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
  const dependents = new Map(nodes.map((n) => [n.id, [] as Card[]]))
  for (const e of lines) {
    if (kind(e) !== 'depends_on') continue
    deps.get(e.fromNode)!.push(byId.get(e.toNode)!)
    dependents.get(e.toNode)!.push(byId.get(e.fromNode)!)
  }
  const cycles = cycleMembers(deps, dependents)
  const rows: { n: Card; no: string; depth: number; root: string }[] = []
  const totals = new Map<
    string,
    { estimate: number; actual: number; progress: number; weight: number; complete: boolean }
  >()
  // Preorder preserves display order. Reverse preorder computes children
  // before their parents without a recursive call for every nesting level.
  const pending = nodes.filter(n => !parent.has(n.id))
    .map((n,i) => ({ n, no:String(i+1), depth:0, root:n.id })).reverse()
  while (pending.length) {
    const row = pending.pop()!
    rows.push(row)
    const kids = children.get(row.n.id)!
    for (let i = kids.length - 1; i >= 0; i--) {
      pending.push({n:kids[i], no:row.no+'.'+(i+1), depth:row.depth+1, root:row.root})
    }
  }
  for (let i = rows.length-1; i >= 0; i--) {
    const n = rows[i].n
    const t = n.grovescope?.task,
      estimate = t?.estimatedHours ?? 0
    const parts = children.get(n.id)!.map(child => totals.get(child.id)!)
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
  }
  const waiting = (n: Card) =>
    deps.get(n.id)!.filter((p) => !totals.get(p.id)!.complete || cycles.has(p.id))
  const ready = (n: Card) =>
    !!n.grovescope?.task &&
    (n.grovescope.task.status ?? 'todo') === 'todo' &&
    !cycles.has(n.id) &&
    !waiting(n).length
  return { byId, parent, children, deps, dependents, cycles, rows, totals, waiting, ready }
}
function layoutLevel(doc: Document): Document {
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

// JSON Canvas has no group membership IDs. Snapshot containment before moving anything.
export function layout(doc: Document): Document {
  const nodes = doc.nodes ?? []
  const frames = nodes.filter((n) => n.type === 'group')
  if (!frames.length) return layoutLevel(doc)
  const members = new Map(frames.map((f) => [f.id, enclosed(f, nodes)]))
  const owner = new Map<string, string>()
  const ambiguous = '複数の枠に重複して所属するノードがあります。枠を分けてから整列してください。'
  // Visit outer frames first, then let the innermost frame own each node.
  frames.sort((a, b) => members.get(b.id)!.length - members.get(a.id)!.length)
  for (const f of frames) {
    for (const n of members.get(f.id)!) {
      if (owner.get(n.id) !== owner.get(f.id) || owner.get(f.id) === n.id) throw Error(ambiguous)
      owner.set(n.id, f.id)
    }
  }
  const placed = new Map(nodes.map((n) => [n.id, { ...n }]))
  function arrange(frame?: Card) {
    const siblings = nodes
      .filter((n) => owner.get(n.id) === frame?.id)
      .map((n) => placed.get(n.id)!)
    if (!siblings.length) return
    const ids = new Set(siblings.map((n) => n.id))
    const edges = doc.edges?.filter((e) => ids.has(e.fromNode) && ids.has(e.toNode))
    const local = layoutLevel({ nodes: siblings, edges }).nodes!
    let right = 0,
      bottom = 0
    for (const n of local) {
      const x = n.x + (frame ? 28 : 0),
        y = n.y
      Object.assign(placed.get(n.id)!, { x, y })
      right = Math.max(right, x + n.width)
      bottom = Math.max(bottom, y + n.height)
    }
    if (frame) Object.assign(placed.get(frame.id)!, { width: right + 28, height: bottom + 28 })
  }
  for (const f of [...frames].reverse()) arrange(f)
  arrange()
  // Resolve local coordinates only after all frame sizes are known.
  for (const f of frames) {
    const origin = placed.get(f.id)!
    for (const n of members.get(f.id)!) {
      if (owner.get(n.id) !== f.id) continue
      const child = placed.get(n.id)!
      child.x += origin.x
      child.y += origin.y
    }
  }
  return { ...doc, nodes: [...placed.values()] }
}

export type Model = ReturnType<typeof analyze>
export function workState(model: Model, n: Card) {
  const task = n.grovescope?.task
  if (model.cycles.has(n.id)) return '循環'
  if (!task) return ''
  if (task.status === 'completed') return '完了'
  if (model.waiting(n).length) return '待ち'
  return model.ready(n) ? '着手可' : '進行中'
}

export function workSummary(model: Model, n: Card) {
  const totals = model.totals.get(n.id)!
  const task = n.grovescope?.task
  if (!task && !totals.weight && !model.cycles.has(n.id)) return
  const aggregate = !!model.children.get(n.id)?.length && !!totals.weight
  const status = workState(model, n) || (totals.complete ? '完了' : '集計')
  const progress = Math.round(totals.progress)
  const waiting = status === '待ち' ? model.waiting(n).map(title).join('、') : ''
  const details = [task?.assignee, task?.end, task?.priority].filter(Boolean).join(' · ')
  return {
    status,
    blocked: task?.status !== 'completed' && (model.cycles.has(n.id) || !!waiting),
    progress,
    waiting,
    details,
    aggregate,
    estimate: totals.estimate,
    actual: totals.actual,
  }
}

// Kosaraju's two passes keep overlapping cycles together. Both use an
// explicit stack so long dependency chains do not consume the JS call stack.
function cycleMembers(forward: Map<string, Card[]>, reverse: Map<string, Card[]>) {
  const order: string[] = [],
    seen = new Set<string>(),
    cycles = new Set<string>()
  for (const start of forward.keys()) {
    if (seen.has(start)) continue
    seen.add(start)
    const path = [{ id: start, index: 0 }]
    while (path.length) {
      const top = path.at(-1)!,
        next = forward.get(top.id)![top.index++]
      if (!next) {
        order.push(top.id)
        path.pop()
      } else if (!seen.has(next.id)) {
        seen.add(next.id)
        path.push({ id: next.id, index: 0 })
      }
    }
  }
  seen.clear()
  for (const start of order.reverse()) {
    if (seen.has(start)) continue
    const component = [start]
    seen.add(start)
    for (const id of component) {
      for (const n of reverse.get(id)!)
        if (!seen.has(n.id)) {
          seen.add(n.id)
          component.push(n.id)
        }
    }
    if (component.length > 1 || forward.get(start)!.some((n) => n.id === start))
      for (const id of component) cycles.add(id)
  }
  return cycles
}
