import type { Card } from './canvas/document'
export type Bounds = Pick<Card, 'x' | 'y' | 'width' | 'height'>
export function GeometryFields({ card, apply }: { card: Card; apply: (b: Bounds) => void }) {
  return (
    <details>
      <summary>位置とサイズ</summary>
      <form
        className="geometry-fields"
        key={[card.x, card.y, card.width, card.height].join(':')}
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const value = (key: string) => Number(data.get(key))
          apply({ x: value('x'), y: value('y'), width: value('width'), height: value('height') })
        }}
      >
        {(['x', 'y', 'width', 'height'] as const).map((k) => (
          <label key={k}>
            {{ x: 'X', y: 'Y', width: '幅', height: '高さ' }[k]}
            <input
              type="number"
              step={1}
              required
              name={k}
              defaultValue={card[k]}
              min={
                k === 'width'
                  ? Math.min(card.width, 76)
                  : k === 'height'
                    ? Math.min(card.height, 48)
                    : Number.MIN_SAFE_INTEGER
              }
              max={Number.MAX_SAFE_INTEGER}
            />
          </label>
        ))}
        <button className="save">位置とサイズを適用</button>
      </form>
    </details>
  )
}
