import type { Card, Document } from './canvas/document.ts'
export const commands = [
  '左揃え',
  '左右中央',
  '右揃え',
  '上揃え',
  '上下中央',
  '下揃え',
  '横に均等',
  '縦に均等',
  '幅を統一',
  '高さを統一',
  '固定する',
  '固定を解除',
] as const
type Operation = (typeof commands)[number] | { dx: number; dy: number }
export function place(
  doc: Document,
  ids: string[],
  op: Operation,
  followers: (n: Card) => Set<Card>,
) {
  const all = doc.nodes ?? [],
    selected = all.filter((n) => ids.includes(n.id))
  if (!selected.length) return doc
  const target =
    selected.find((n) => n.grovescope?.locked) ??
    selected.find((n) => n.id === ids[0]) ??
    selected[0]
  const changes = new Map<Card, Card>()
  const vertical = op === '縦に均等',
    axis = vertical ? 'y' : 'x',
    dim = vertical ? 'height' : 'width'
  const order = selected.slice().sort((a, b) => a[axis] - b[axis])
  const last = order.at(-1)!
  const gap =
    (last[axis] + last[dim] - order[0][axis] - order.reduce((sum, n) => sum + n[dim], 0)) /
    Math.max(1, order.length - 1)
  let cursor = order[0][axis]
  for (const n of order) {
    const t = { ...n }
    const pos = Math.round(cursor)
    cursor += gap + n[dim]
    if (op === '固定する' || op === '固定を解除') {
      changes.set(n, { ...n, grovescope: { ...n.grovescope, locked: op === '固定する' } })
      continue
    }
    if (n.grovescope?.locked) continue
    if (typeof op === 'object') {
      t.x += op.dx
      t.y += op.dy
    } else
      switch (op) {
        case '左揃え':
          t.x = target.x
          break
        case '右揃え':
          t.x = target.x + target.width - t.width
          break
        case '左右中央':
          t.x = target.x + Math.round((target.width - t.width) / 2)
          break
        case '上揃え':
          t.y = target.y
          break
        case '下揃え':
          t.y = target.y + target.height - t.height
          break
        case '上下中央':
          t.y = target.y + Math.round((target.height - t.height) / 2)
          break
        case '幅を統一':
          t.width = target.width
          break
        case '高さを統一':
          t.height = target.height
          break
        default:
          t[axis] = pos
      }
    changes.set(n, t)
  }
  for (const n of selected) {
    const t = changes.get(n)
    if (t && (t.x !== n.x || t.y !== n.y))
      for (const child of followers(n))
        if (!changes.has(child) && !child.grovescope?.locked)
          changes.set(child, { ...child, x: child.x + t.x - n.x, y: child.y + t.y - n.y })
  }
  return { ...doc, nodes: all.map((n) => changes.get(n) ?? n) }
}
