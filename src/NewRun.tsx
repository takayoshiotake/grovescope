import { useRef, useState } from 'react'
import { Files } from 'lucide-react'
import { read, write, type Document } from './canvas/document'
import { newRun } from './run'

export function NewRun({ doc, name }: { doc: Document; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const count = doc.nodes?.filter((n) => n.grovescope?.task).length
  if (!count) return null
  return (
    <>
      <button
        title="実施用コピーを作成"
        onClick={() => {
          setError('')
          dialog.current?.querySelector('form')?.reset()
          dialog.current?.showModal()
        }}
      >
        <Files />
        <span>実施用コピー</span>
      </button>
      <dialog className="settings" aria-label="実施用コピー" ref={dialog}>
        <div className="row">
          <b>実施用コピー</b>
          <button onClick={() => dialog.current?.close()}>閉じる</button>
        </div>
        <p>
          全 {count}{' '}
          件を未着手に戻し、進捗率・実績・実施履歴を除いたファイルを保存します。今のファイルは変わりません。
        </p>
        <form
          className="stack-form"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const stem = String(data.get('filename'))
              .trim()
              .replace(/\.canvas$/i, '')
              .trim()
            const filename = stem + '.canvas'
            if (
              !stem ||
              /[\\/:*?"<>|]/.test(stem) ||
              filename.toLowerCase() ===
                name
                  .replace(/\.canvas$/i, '')
                  .trim()
                  .toLowerCase() +
                  '.canvas'
            ) {
              setError('原本と異なる有効なファイル名を指定してください。')
              return
            }
            try {
              const source = write(newRun(doc, data.has('owner'), data.has('dates')))
              read(source)
              const a = document.createElement('a')
              a.download = filename
              a.href = URL.createObjectURL(new Blob([source], { type: 'application/json' }))
              a.click()
              setTimeout(() => URL.revokeObjectURL(a.href), 30000)
              dialog.current?.close()
            } catch (err) {
              setError(String(err))
            }
          }}
        >
          <label>
            コピーのファイル名
            <input
              name="filename"
              key={name}
              required
              defaultValue={name.replace(/\.canvas$/i, '') + '-run.canvas'}
            />
          </label>
          <label className="tick">
            <input type="checkbox" name="owner" defaultChecked />
            担当者を引き継ぐ
          </label>
          <label className="tick">
            <input type="checkbox" name="dates" />
            予定日を引き継ぐ
          </label>
          <small>
            本文、メモ、マイルストーン、添付先と外部参照は残ります。添付ファイルを使う場合は原本と同じフォルダに置いてください。
          </small>
          {error && <div role="alert">{error}</div>}
          <button className="save">コピーをダウンロード</button>
        </form>
      </dialog>
    </>
  )
}
