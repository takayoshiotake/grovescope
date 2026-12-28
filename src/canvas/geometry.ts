import type { Card } from './document.ts'

export function enclosed(group: Card, cards: Card[]) {
  return cards.filter(
    (n) =>
      n.id !== group.id &&
      n.x >= group.x &&
      n.y >= group.y &&
      n.x + n.width <= group.x + group.width &&
      n.y + n.height <= group.y + group.height,
  )
}
