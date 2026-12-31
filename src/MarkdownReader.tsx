import { useContext, useEffect, useRef, useState } from 'react'
import { Files, SourceFolder } from './Assets'
import { Preview } from './graph'
import { prefix } from './workspace'

export function MarkdownReader({ path, back, close }: {
  path: string; back?: () => void; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { assets } = useContext(Files)
  const file = assets.get(path)
  const [text, setText] = useState('')
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  useEffect(() => {
    let live = true
    setText('')
    dialog.current?.querySelector('article')?.scrollTo(0, 0)
    if (file) void file.text().then(value => {
      if (live) setText(value)
    }, () => { if (live) setText('ファイルを読み込めませんでした。フォルダを開き直してください。') })
    return () => { live = false }
  }, [file])
  return (
    <dialog ref={dialog} className="md-reader" aria-label={path} onCancel={close}>
      <div className="row">
        {back && <button onClick={back}>戻る</button>}
        <b>{path}</b>
        <button onClick={close}>閉じる</button>
      </div>
      <article tabIndex={0}>
        <SourceFolder.Provider value={prefix(path)}>
          <Preview text={text} />
        </SourceFolder.Provider>
      </article>
    </dialog>
  )
}
