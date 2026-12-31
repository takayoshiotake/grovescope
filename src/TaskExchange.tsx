import { useRef, useState } from 'react'
import type { Document } from './canvas/document'
import { taskCsv, previewTasks } from './taskCsv'

export function TaskExchange({ doc, name, apply }: {
  doc: Document; name: string; apply: (next: Document) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const version = useRef(0)
  const [confirmed, confirmLegacy] = useState(false)
  const [mounted, mount] = useState(false)
  const [error, report] = useState('')
  const [preview, show] = useState<(ReturnType<typeof previewTasks> & {base: Document})>()
  function reset() {
    version.current++
    confirmLegacy(false)
    report('')
    show(undefined)
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([taskCsv(doc)], {type:'text/csv;charset=utf-8'}))
    a.download = name.split('/').pop()!.replace(/\.canvas$/i,'') + '-tasks.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  async function inspect(file?: File) {
    reset()
    if (!file) return
    const token = version.current
    try {
      if (file.size > 10 * 1024 * 1024) throw Error('10 MiB 以下の CSV を選んでください')
      const bytes = await file.arrayBuffer()
      if (token !== version.current) return
      const source = new TextDecoder('utf-8',{fatal:true}).decode(bytes)
      show({base:doc,...previewTasks(doc,source)})
    } catch (err) {
      if (token === version.current) report(String(err))
    }
  }
  const count = doc.nodes?.filter(n => n.grovescope?.task).length ?? 0
  return <>
    <button onClick={() => { mount(true); dialog.current?.showModal() }}>作業 CSV</button>
    <dialog className="settings" ref={dialog} aria-label="作業 CSV" onClose={() => { reset(); mount(false) }}>
      <h3>作業 CSV · {count} 件</h3>
      <p>{name} の全作業が対象です。CSV は表計算ソフトですべての列を文字列として開いてください。</p>
      <button disabled={!count} onClick={download}>CSV を保存</button>
      <p>担当（assignee）、開始日（start）、終了日（end）のみ変更できます。日付は YYYY-MM-DD、空欄は削除です。original は競合確認用の元の値です。変更しないでください。</p>
      {mounted && <label>変更した CSV を選択
        <input type="file" disabled={!count} accept=".csv,text/csv" onChange={e => {
          void inspect(e.target.files?.[0])
          e.target.value = ''
        }} />
      </label>}
      {error && <p role="alert">{error}</p>}
      {preview && (preview.base !== doc ? <p role="alert">作業が更新されました。再度 CSV を選択してください。</p> : <>
        {preview.legacy && <label>
          <input type="checkbox" checked={confirmed} onChange={e => confirmLegacy(e.target.checked)} />
          旧 CSV は別編集を検出できません。上書きする差分を確認しました
        </label>}
        {preview.conflicts.length > 0 && <details open>
          <summary>競合 {preview.conflicts.length} 項目 · 該当作業は反映対象外</summary>
          {preview.conflicts.map(({id,name,field,current,incoming},i) =>
            <p key={i} style={{overflowWrap:'anywhere'}}>{name}（{id}） · {field}　現在 {current || '空欄'} / CSV {incoming || '空欄'}</p>)}
        </details>}
        <p role="status">変更 {preview.changes.length} 件</p>
        <div style={{maxHeight:'32vh',overflow:'auto'}}>
          {preview.changes.map(({id,name,field,before,after},i) =>
            <p key={i} style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>
              {name}（{id}） · {field}　{before || '空欄'} → {after || '削除'}
            </p>)}
        </div>
        <button className="save" disabled={!preview.changes.length || (preview.legacy && !confirmed)} onClick={() => {
          apply(preview.next)
          dialog.current?.close()
        }}>変更を反映</button>
      </>)}
      <button onClick={() => dialog.current?.close()}>閉じる</button>
    </dialog>
  </>
}
