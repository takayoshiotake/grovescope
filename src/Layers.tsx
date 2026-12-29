import { useRef, useState } from 'react'
import { Layers as Icon } from 'lucide-react'
import { read, type Document } from './canvas/document'
import { cardView, lineView } from './graph'
import type { UndoState } from './history'
export type Layer = {
  name: string
  doc: Document
  saved: Document
  undo?: UndoState
  opacity: number
}
export async function loadFolder(files: File[]) {
  const roots = files
    .filter((f) => f.webkitRelativePath.split('/').length === 2 && /\.canvas$/i.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true }))
  if (!roots.length) throw Error('直下に .canvas がありません')
  const layers: Layer[] = [],
    errors: string[] = []
  for (const file of roots) {
    try {
      const doc = read(await file.text())
      layers.push({ name: file.name, doc, saved: doc, opacity: 0 })
    } catch {
      errors.push(file.name)
    }
  }
  if (!layers.length) throw Error('読み込めませんでした：' + errors.join('、'))
  return { layers, errors }
}
export function overlay(layers: Layer[], active: number, doc: Document) {
  const used = new Set([...(doc.nodes ?? []), ...(doc.edges ?? [])].map((n) => n.id))
  let seq = 0
  function unique() {
    let id
    do {
      id = 'grove-ref-' + seq++
    } while (used.has(id))
    used.add(id)
    return id
  }
  const nodes = [],
    edges = []
  for (const [index, l] of layers.entries()) {
    if (active === index || !l.opacity) continue
    const cards = l.doc.nodes ?? [],
      byId = new Map(cards.map((n) => [n.id, n])),
      ids = new Map(cards.map((n) => [n.id, unique()]))
    for (const n of cards) {
      const item = cardView(n, (doc.nodes?.length ?? 0) + nodes.length + 1, false)
      nodes.push({
        ...item,
        data: { ...item.data, sourceDoc: l.doc },
        id: ids.get(n.id)!,
        className: n.type + ' reference-layer',
        draggable: false,
        connectable: false,
        selectable: false,
        focusable: false,
        style: { ...item.style, opacity: l.opacity / 100 },
      })
    }
    for (const e of l.doc.edges ?? []) {
      const item = lineView(e, byId, false)
      edges.push({
        ...item,
        id: unique(),
        source: ids.get(e.fromNode)!,
        target: ids.get(e.toNode)!,
        className: 'reference-layer',
        selectable: false,
        focusable: false,
        reconnectable: false,
        style: { ...item.style, opacity: l.opacity / 100 },
        labelStyle: { opacity: l.opacity / 100 },
      })
    }
  }
  return { nodes, edges }
}
export function Layers({
  layers,
  active,
  change,
  switchTo,
  load,
  dirty,
}: {
  layers: Layer[]
  active: number
  change: (layers: Layer[]) => void
  switchTo: (i: number) => void
  load: (a: Layer[]) => boolean
  dirty: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, report] = useState(''),
    [loading, setLoading] = useState(false)
  function choose() {
    const input = document.createElement('input')
    input.type = 'file'
    if (!('webkitdirectory' in input)) {
      report('このブラウザはフォルダ選択に対応していません')
      return
    }
    input.webkitdirectory = true
    input.onchange = async () => {
      if (!input.files?.length) return
      setLoading(true)
      try {
        const { layers, errors } = await loadFolder(Array.from(input.files))
        if (load(layers)) report(errors.length ? '読み込み対象外：' + errors.join('、') : '')
      } catch (e) {
        report(String(e))
      } finally {
        setLoading(false)
      }
    }
    input.click()
  }
  return (
    <>
      <button title="ワークスペース" onClick={() => dialog.current?.showModal()}>
        <Icon />
        {layers.length > 0 && layers.length}
      </button>
      <dialog
        className="settings layers"
        ref={dialog}
        onCancel={(e) => {
          if (loading) e.preventDefault()
        }}
      >
        <div className="row">
          <b>ワークスペース</b>
          <button disabled={loading} onClick={() => dialog.current?.close()}>
            閉じる
          </button>
        </div>
        <button className="save" disabled={loading} onClick={choose}>
          {loading ? '読み込み中…' : 'フォルダを開く'}
        </button>
        <small>
          直下の .canvas
          を読み込みます。保存は編集中の1枚をダウンロードします。未保存の各ファイルは閉じる前に保存してください。
        </small>
        {error && <p role="alert">{error}</p>}
        {layers.length > 0 && (
          <>
            <b>編集するファイル</b>
            <select
              aria-label="編集するファイル"
              value={active}
              onChange={(e) => switchTo(Number(e.target.value))}
            >
              {layers.map((l, i) => (
                <option key={i} value={i}>
                  {(i === active ? dirty : l.saved !== l.doc) ? '● ' : ''}
                  {l.name}
                </option>
              ))}
            </select>
            <div className="row">
              <b>重ねて表示</b>
              <button onClick={() => change(layers.map((l) => ({ ...l, opacity: 0 })))}>
                単独表示
              </button>
            </div>
            <small>グラフ上でのみ表示。チェックしたファイルは参照専用です。</small>
            {layers.map((l, i) =>
              i === active ? null : (
                <div key={i}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!l.opacity}
                      onChange={(e) =>
                        change(
                          layers.map((x) =>
                            x === l ? { ...x, opacity: e.target.checked ? 40 : 0 } : x,
                          ),
                        )
                      }
                    />
                    {l.name}
                  </label>
                  {!!l.opacity && (
                    <div className="row">
                      <input
                        aria-label={l.name + ' 不透明度'}
                        type="range"
                        min="5"
                        max="100"
                        step="5"
                        value={l.opacity}
                        onChange={(e) =>
                          change(
                            layers.map((x) =>
                              x === l ? { ...x, opacity: Number(e.target.value) } : x,
                            ),
                          )
                        }
                      />
                      {l.opacity}%
                    </div>
                  )}
                </div>
              ),
            )}
          </>
        )}
      </dialog>
    </>
  )
}
