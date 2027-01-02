import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Files, SourceFolder } from './Assets'
import { Preview } from './graph'
import { prefix } from './workspace'

export function MarkdownReader({ path, depth, back, close }: {
  depth: number; path: string; back?: () => void; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { assets } = useContext(Files)
  const file = assets.get(path)
  const article = useRef<HTMLElement>(null)
  const positions = useRef(new Map<number, { top: number; index: number }>())
  const [loaded, setLoaded] = useState<{ file: File; text: string }>()
  // Close before React detaches the dialog so the browser restores focus.
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  useEffect(() => {
    let live = true
    setLoaded(undefined)
    if (file) void file.arrayBuffer().then(bytes => {
      if (!live) return
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        setLoaded({ file, text })
      } catch {
        setLoaded({ file, text: 'Markdown を UTF-8 で読み取れません。文字コードを確認してください。' })
      }
    }, () => { if (live) setLoaded({ file, text: 'ファイルを読み込めませんでした。フォルダを開き直してください。' }) })
    return () => { live = false }
  }, [file])
  useLayoutEffect(() => {
    const body = article.current
    if (!body || !loaded || loaded.file !== file) return
    const saved = positions.current.get(depth)
    positions.current.delete(depth)
    body.scrollTop = saved?.top ?? 0
    const link = saved && body.querySelectorAll<HTMLButtonElement>('button.md-link')[saved.index]
    const target = link ?? body
    target.focus({ preventScroll: true })
  }, [loaded, depth, file])
  return (
    <dialog ref={dialog} className="md-reader" aria-label={path} onCancel={close}>
      <div className="row">
        {back && <button onClick={back}>戻る</button>}
        <b>{path}</b>
        <button onClick={close}>閉じる</button>
      </div>
      <article ref={article} tabIndex={0} onClickCapture={event => {
        if (!(event.target instanceof Element)) return
        const link = event.target.closest('button.md-link')
        if (!link) return
        const body = event.currentTarget
        const index = [...body.querySelectorAll('button.md-link')].indexOf(link)
        positions.current.set(depth, { top: body.scrollTop, index })
      }}>
        <SourceFolder.Provider value={prefix(path)}>
          <Preview text={loaded && loaded.file === file ? loaded.text : ''} />
        </SourceFolder.Provider>
      </article>
    </dialog>
  )
}
