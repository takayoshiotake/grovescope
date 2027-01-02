import { pageSchema } from '../pages.ts'
import { metadata, checkTree } from '../work.ts'
import { z } from 'zod'

// Retain properties owned by other editors at every level of the document.
const color = z.string().regex(/^(?:[1-6]|#[\da-fA-F]{6})$/)
const side = z.enum(['top', 'right', 'bottom', 'left'])
const end = z.enum(['none', 'arrow'])
const common = {
  grovescope: metadata.optional(),
  id: z.string(),
  x: z.int(),
  y: z.int(),
  width: z.int(),
  height: z.int(),
  color: color.optional(),
}
const node = z.discriminatedUnion('type', [
  z.looseObject({ ...common, type: z.literal('text'), text: z.string() }),
  z.looseObject({
    ...common,
    type: z.literal('file'),
    file: z.string(),
    subpath: z.string().startsWith('#').optional(),
  }),
  z.looseObject({ ...common, type: z.literal('link'), url: z.string() }),
  z.looseObject({
    ...common,
    type: z.literal('group'),
    label: z.string().optional(),
    background: z.string().optional(),
    backgroundStyle: z.enum(['cover', 'ratio', 'repeat']).optional(),
  }),
])
const edge = z.looseObject({
  grovescope: z.looseObject({ type: z.string().optional() }).optional(),
  id: z.string(),
  fromNode: z.string(),
  toNode: z.string(),
  fromSide: side.optional(),
  toSide: side.optional(),
  fromEnd: end.optional(),
  toEnd: end.optional(),
  color: color.optional(),
  label: z.string().optional(),
})
const schema = z.looseObject({
  grovescope: z
    .looseObject({
      holidays: z.array(z.iso.date()).optional(),
      workingDates: z.array(z.iso.date()).optional(),
      views: z
        .array(
          z.looseObject({
            name: z.string(),
            viewport: z.looseObject({ x: z.number(), y: z.number(), zoom: z.number().positive() }),
            area: z
              .looseObject({ center: z.string(), depth: z.int().min(1).max(100), relation: z.string() })
              .optional(),
            folds: z.array(z.string()),
          }),
        )
        .optional(),
      pages: z.array(pageSchema).optional(),
      guides: z
        .array(
          z.looseObject({
            axis: z.enum(['x', 'y']),
            position: z.int(),
            locked: z.boolean().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
  tagStyles: z
    .array(
      z.looseObject({
        name: z.string(),
        color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
        indicator: z.boolean(),
      }),
    )
    .optional(),
  nodes: z.array(node).optional(),
  edges: z.array(edge).optional(),
})
export type Document = z.infer<typeof schema>
export type Card = z.infer<typeof node>
export type Line = z.infer<typeof edge>
export type Side = z.infer<typeof side>

// JSON.parse can silently round identifiers or turn a large exponent into
// Infinity (saved as null). Compare decimal values, allowing 1.0 and 1e0.
function decimal(token: string) {
  const [mantissa, exponent] = token.toLowerCase().split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  const digits = (whole + fraction).replace(/^-?0*/, '')
  if (!digits) return '0'
  let end = digits.length
  while (digits[end - 1] === '0') end--
  const significant = digits.slice(0, end)
  return significant + 'e' + (Number(exponent ?? 0) - fraction.length + digits.length - end)
}

function checkNumber(_key: string, value: unknown, context?: { source?: string }) {
  if (typeof value !== 'number') return value
  const token = context?.source
  if (!Number.isFinite(value) || (token
    ? token !== String(value) && decimal(token) !== decimal(String(value))
    : Number.isInteger(value) && !Number.isSafeInteger(value))) {
    throw new Error('保存時に値が変わる可能性のある数値を含むため読み込めません。')
  }
  return value
}

export function parseCanvasJSON(source: string): unknown {
  const json = source.replace(/^\uFEFF/, '')
  // Short integer coordinates need no per-property callback.
  const verify = /\d{16}|\d[eE]|\d\.\d/.test(json)
  return JSON.parse(json, verify ? checkNumber : undefined)
}

export function read(source: string): Document {
  return validateCanvas(parseCanvasJSON(source))
}

export function validateCanvas(value: unknown): Document {
  const result = schema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    throw new Error(issue.path.join('.') + ' — ' + issue.message)
  }
  const doc = result.data
  const ids = new Set<string>()
  for (const n of doc.nodes ?? []) {
    if (ids.has(n.id)) throw new Error('重複したノード ID: ' + n.id)
    ids.add(n.id)
  }
  const lines = new Set<string>()
  for (const e of doc.edges ?? []) {
    if (lines.has(e.id)) throw new Error('重複した接続線 ID: ' + e.id)
    if (!ids.has(e.fromNode) || !ids.has(e.toNode)) throw new Error('接続先がありません: ' + e.id)
    lines.add(e.id)
  }
  checkTree(doc.edges ?? [])
  return doc
}

export function write(doc: Document) {
  return JSON.stringify(doc, null, 2) + '\n'
}

export function remove(doc: Document, nodes: Set<string>, edges: Set<string>): Document {
  return {
    ...doc,
    nodes: doc.nodes?.filter((n) => !nodes.has(n.id)),
    edges: doc.edges?.filter(
      (e) => !edges.has(e.id) && !nodes.has(e.fromNode) && !nodes.has(e.toNode),
    ),
  }
}

export { enclosed } from './geometry.ts'

export function duplicate(doc: Document, selection: Set<string>, offset: number) {
  const picked = doc.nodes?.filter((n) => selection.has(n.id)) ?? []
  const ids = new Map(picked.map((n) => [n.id, crypto.randomUUID()]))
  const nodes = picked.map((n) => ({ ...n, id: ids.get(n.id)!, x: n.x + offset, y: n.y + offset }))
  const edges = (doc.edges ?? [])
    .filter((e) => ids.has(e.fromNode) && ids.has(e.toNode))
    .map((e) => ({
      ...e,
      id: crypto.randomUUID(),
      fromNode: ids.get(e.fromNode)!,
      toNode: ids.get(e.toNode)!,
    }))
  return { nodes, edges }
}
