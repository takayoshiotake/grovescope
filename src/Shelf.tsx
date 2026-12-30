import { useRef, useState } from 'react'
import { Archive } from 'lucide-react'
import { decodeBackup, compareDocs, prefix } from './storage'
import type { Document } from './canvas/document'
export function Shelf({
  name,
  doc,
  open,
}: {
  name: string
  doc: Document
  open: (d: Document, name: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [items, setItems] = useState<string[]>([]),
    [error, report] = useState('')
  function refresh() {
    try {
      setItems(
        Object.keys(localStorage)
          .filter((k) => k.startsWith(prefix))
          .sort()
          .reverse(),
      )
      report('')
    } catch {
      report('ブラウザの保存領域を開けません')
    }
  }
  return (
    <>
      <button
        title="ローカル保存履歴"
        onClick={() => {
          refresh()
          dialog.current?.showModal()
        }}
      >
        <Archive /> ローカル保存履歴
      </button>
      <dialog ref={dialog} className="settings shelf">
        <div className="row">
          <b>ローカル保存履歴</b>
          <button onClick={() => dialog.current?.close()}>閉じる</button>
        </div>
        <small>
          このブラウザだけに保存します。履歴の消去に備え、ファイルにも保存してください。
        </small>
        <form
          className="stack-form"
          onSubmit={(e) => {
            e.preventDefault()
            try {
              const label = String(new FormData(e.currentTarget).get('label')).trim()
              localStorage.setItem(
                prefix + Date.now() + '-' + crypto.randomUUID(),
                JSON.stringify({ name: label || name, doc }),
              )
              refresh()
            } catch {
              report('保存できません。空き容量とブラウザの設定を確認してください。')
            }
          }}
        >
          <label>
            保存名
            <input name="label" key={name} defaultValue={name} />
          </label>
          <button className="save">新しい版を保存</button>
        </form>
        {error && <div role="alert">{error}</div>}
        <small>保存版から現在までのノード・線の差分</small>
        {items.map((k) => (
          <Snapshot
            key={k}
            id={k}
            current={doc}
            remove={() => {
              if (confirm('この保存版を削除しますか？')) {
                try {
                  localStorage.removeItem(k)
                  refresh()
                } catch {
                  report('削除できません')
                }
              }
            }}
            restore={(d, n) => {
              dialog.current?.close()
              open(d, n)
            }}
          />
        ))}
      </dialog>
    </>
  )
}
function Snapshot({
  id,
  current,
  remove,
  restore,
}: {
  id: string
  current: Document
  remove: () => void
  restore: (d: Document, n: string) => void
}) {
  let item
  try {
    item = decodeBackup(localStorage.getItem(id) ?? '')
  } catch {
    return (
      <div>
        読み込めない保存版 <button onClick={remove}>削除</button>
      </div>
    )
  }
  const { doc, name } = item
  const diff = compareDocs(doc, current)
  return (
    <section>
      <b>{name}</b>
      <div>{new Date(Number(id.slice(prefix.length).split('-')[0])).toLocaleString()}</div>
      <small>
        追加 {diff.added} ・変更 {diff.modified} ・削除 {diff.removed}
      </small>
      <div className="row">
        <button onClick={() => restore(doc, name)}>この版を開く</button>
        <button className="danger" onClick={remove}>
          削除
        </button>
      </div>
    </section>
  )
}
