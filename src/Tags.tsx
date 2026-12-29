import { createContext, useContext } from 'react'
import type { Document, Card } from './canvas/document'
export const Styles = createContext<Document['tagStyles']>([])
export function Tags({ n }: { n: Card }) {
  const styles = useContext(Styles)
  return (
    <>
      {n.grovescope?.tags?.map((name, i) => {
        const style = styles?.find((t) => t.name === name)
        return (
          <small
            key={i}
            title={name}
            aria-label={name}
            className={'tag ' + (style?.indicator ? 'indicator' : '')}
          >
            {style && <i style={{ background: style.color }} />}
            <span>#{name}</span>
          </small>
        )
      })}
    </>
  )
}
