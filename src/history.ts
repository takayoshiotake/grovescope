import { useRef, useState } from 'react'
import type { Document } from './canvas/document'

export type UndoState = { past: Document[]; future: Document[] }
export function useDocument(initial: Document) {
  const [doc, setDoc] = useState(initial)
  const current = useRef(initial)
  const past = useRef<Document[]>([])
  const future = useRef<Document[]>([])
  const batch = useRef<string | undefined>(undefined)

  function show(next: Document) {
    current.current = next
    setDoc(next)
  }
  function edit(change: (doc: Document) => Document, key?: string) {
    const next = change(current.current)
    if (current.current === next) return
    if (!key || batch.current !== key) {
      past.current.push(current.current)
      if (past.current.length > 100) past.current.shift()
    }
    batch.current = key
    future.current = []
    show(next)
  }
  function step(redo = false) {
    const next = (redo ? future : past).current.pop()
    if (!next) return
    batch.current = undefined
    ;(redo ? past : future).current.push(current.current)
    show(next)
  }
  function reset(next: Document, state?: UndoState) {
    past.current = state?.past ?? []
    future.current = state?.future ?? []
    batch.current = undefined
    show(next)
  }
  return {
    doc,
    latest: current,
    snapshot: () => ({ past: past.current, future: future.current }),
    edit,
    step,
    reset,
    canUndo: !!past.current.length,
    canRedo: !!future.current.length,
    finish: () => {
      batch.current = undefined
    },
  }
}
