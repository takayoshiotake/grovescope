import { useEffect, useRef, useState } from 'react'
import { Preview } from './graph'

export function Editor({
  json,
  initial,
  apply,
  close,
}: {
  json: boolean
  initial: string
  apply: (text: string) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState(initial)
  const [error, setError] = useState('')
  const [mode, setMode] = useState(() =>
    matchMedia('(max-width: 760px)').matches ? '編集' : '分割',
  )
  const title = json ? 'Raw JSON' : 'Markdown'
  useEffect(() => {
    dialog.current!.showModal()
    dialog.current!.querySelector('textarea')?.focus()
  }, [])
  useEffect(() => {
    if (text === initial) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [initial, text])
  function commit() {
    try {
      if (text !== initial) apply(text)
      close()
    } catch (err) {
      setError(String(err))
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={close}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          if (!e.nativeEvent.isComposing) commit()
        }
      }}
    >
      <div className="row">
        <b>{title}</b>
        {!json && (
          <div className="row modes">
            {['編集', '分割', 'プレビュー'].map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
                {m}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="panes">
        <textarea
          aria-label={title + ' 原文'}
          hidden={!json && mode === 'プレビュー'}
          spellCheck={false}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setError('')
          }}
        />
        {!json && mode !== '編集' && (
          <article aria-label="プレビュー">
            <Preview text={text} />
          </article>
        )}
      </div>
      {error && (
        <div className="problem" role="alert">
          {error}
        </div>
      )}
      <div className="row">
        <small>{text.length.toLocaleString()} 文字</small>
        <button onClick={close}>キャンセル</button>
        <button className="save" onClick={commit}>
          反映
        </button>
      </div>
    </dialog>
  )
}
