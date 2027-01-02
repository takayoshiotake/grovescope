import { lineEnding, restoreLineBreaks, textareaValue } from './lineBreaks'
import { useContext, useLayoutEffect } from 'react'
import { Files } from './Assets'
import { attach } from './disk'
import { useEffect, useRef, useState } from 'react'
import { Preview } from './graph'

export function Editor({
  json,
  initial,
  origin,
  start,
  apply,
  close,
}: {
  json: boolean
  initial: string
  start?: string | number
  origin?: HTMLTextAreaElement | null
  apply: (text: string) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const original = textareaValue(initial)
  const [draft, setDraft] = useState(initial)
  const text = textareaValue(draft)
  function setText(value: string) {
    // Each input has its own edit range. Comparing only on Apply loses
    // mixed separators between two unrelated edits.
    setDraft(value === original ? initial : restoreLineBreaks(format === 'Mixed' ? draft : initial, value))
  }
  const [format] = useState(() => lineEnding(initial))
  const [ending, setEnding] = useState<string>(format)
  const changed = text !== original || ending !== format
  const [error, setError] = useState('')
  const [mode, setMode] = useState(() =>
    matchMedia('(max-width: 760px)').matches ? '編集' : '分割',
  )
  const { dir, add } = useContext(Files)
  const [writing, setWriting] = useState(false)
  async function insert(file: File) {
    if (!dir || writing || mode === 'プレビュー') return
    const t = dialog.current!.querySelector('textarea')!,
      a = t.selectionStart,
      b = t.selectionEnd
    setWriting(true)
    try {
      const path = await attach(dir, file)
      add(path, file)
      const label = file.name.replace(/[^a-zA-Z0-9.ぁ-んァ-ン一-龯_-]/g, '_')
      const md = (file.type.startsWith('image/') ? '!' : '') + '[' + label + '](' + path + ')'
      setText(text.slice(0, a) + md + text.slice(b))
      setError('')
      requestAnimationFrame(() => {
        t.focus()
        t.setSelectionRange(a + md.length, a + md.length)
      })
    } catch (e) {
      setError(String(e))
    } finally {
      setWriting(false)
    }
  }
  const title = json ? 'Raw JSON' : 'Markdown'
  useLayoutEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    const source = modal.querySelector('textarea')!
    if (origin && origin.value === original)
      source.setSelectionRange(origin.selectionStart, origin.selectionEnd, origin.selectionDirection)
    else if (typeof start === 'number') source.setSelectionRange(start, start)
    else if (start) {
      // Use the original UTF-16 offsets even when case folding changes length.
      const literal = start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const match = new RegExp(literal, 'iu').exec(original)
      if (match) {
        const end = match.index + match[0].length
        source.setSelectionRange(end, end)
      }
    }
    source.focus()
    return () => modal.close()
  }, [])
  useEffect(() => {
    if (!changed) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])
  const resume = useRef(false)
  useLayoutEffect(() => {
    if (!resume.current) return
    resume.current = false
    dialog.current?.querySelector('textarea')?.focus({ preventScroll: true })
  }, [mode])
  function cancel() {
    if (writing) return
    if (changed && !confirm('反映していない変更を破棄しますか？')) return
    close()
    if (origin) requestAnimationFrame(() => {
      if (origin.isConnected && origin.value === original) origin.focus({ preventScroll: true })
    })
  }
  function commit() {
    try {
      if (changed) {
        if (ending === format) apply(draft)
        else apply(ending === 'CRLF' ? text.replaceAll('\n', '\r\n') : text)
      }
      const source = dialog.current!.querySelector('textarea')!
      const { selectionStart, selectionEnd, selectionDirection } = source
      close()
      if (origin) requestAnimationFrame(() => {
        if (!origin.isConnected || origin.value !== text) return
        origin.setSelectionRange(selectionStart, selectionEnd, selectionDirection)
        origin.focus({ preventScroll: true })
      })
    } catch (err) {
      setError(String(err))
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          if (!writing && !e.nativeEvent.isComposing) commit()
        }
      }}
    >
      <div className="row">
        <b>{title}</b>
        {!json && (
          <div className="row modes">
            {['編集', '分割', 'プレビュー'].map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => {
                resume.current = mode === 'プレビュー' && m !== mode
                setMode(m)
              }}>
                {m}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="panes">
        <textarea
          readOnly={writing}
          onPaste={(e) => {
            const f = e.clipboardData.files[0]
            if (dir && !json && f) {
              e.preventDefault()
              void insert(f)
            }
          }}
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
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <small>{text.length.toLocaleString()} 文字</small>
        {!json && text.includes('\n') && (
          <select aria-label="改行形式" value={ending} onChange={e => setEnding(e.target.value)}>
            {(format === 'Mixed' || format === 'CR') && <option>{format}</option>}
            <option>LF</option>
            <option>CRLF</option>
          </select>
        )}
        {dir && !json && (
          <button
            disabled={writing || mode === 'プレビュー'}
            title={mode === 'プレビュー' ? '編集または分割で挿入位置を選択' : 'assets に直ちに保存'}
            onClick={() => {
              const i = document.createElement('input')
              i.type = 'file'
              i.onchange = () => {
                if (i.files?.[0]) void insert(i.files[0])
              }
              i.click()
            }}
          >
            添付
          </button>
        )}
        <button disabled={writing} onClick={cancel}>
          キャンセル
        </button>
        <button className="save" disabled={writing} onClick={commit}>
          反映
        </button>
      </div>
    </dialog>
  )
}
