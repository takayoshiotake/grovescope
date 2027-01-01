import { PublicPicker } from './PublicPicker'
import { MarkerType } from '@xyflow/react'
import { canvasSource, getPicker, loadDisk, createCanvas, type Disk, type Assets } from './disk'
import { configPath, order, prefix, resolveLink, readWorkspace, type Workspace } from './workspace'
import { githubFolder, githubWorkspace } from './github'
import { useEffect, useRef, useState } from 'react'
import { Layers as Icon } from 'lucide-react'
import { read, type Document } from './canvas/document'
import { cardView, lineView } from './graph'
import type { UndoState } from './history'
export type Layer = {
  disk?: Disk
  name: string
  doc: Document
  saved: Document
  undo?: UndoState
  opacity: number
}
export async function loadFolder(files: File[]) {
  const paths = new Map(files.map(f => [f.webkitRelativePath.split('/').slice(1).join('/'), f]))
  const manifest = paths.get(configPath)
  return readLayers(paths, manifest ? await readWorkspace(manifest) : undefined)
}

async function readLayers(files: Assets, config?: Workspace) {
  const layers: Layer[] = [], errors: string[] = [], assets: Assets = new Map()
  const bases = (config?.folders ?? ['']).map(f => f ? f + '/' : '')
  for (const [name, file] of files) {
    const base = prefix(name)
    if (bases.some(b => base === b + 'assets/')) assets.set(name, file)
    if (!bases.includes(base)) continue
    if (/\.md$/i.test(name)) assets.set(name, file)
    if (!/\.canvas$/i.test(name)) continue
    try {
      const doc = read(await canvasSource(file))
      layers.push({ name, doc, saved: doc, opacity: 0 })
    } catch {
      errors.push(name)
    }
  }
  order(layers, config)
  if (!layers.length) throw Error(errors.length ? '読み込めませんでした：' + errors.join('、') : '直下に .canvas がありません')
  return { layers, errors, assets }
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
  const idsByFile = new Map<string, Map<string, string>>()
  if (layers[active])
    idsByFile.set(layers[active].name, new Map(doc.nodes?.map((n) => [n.id, n.id])))
  for (const [index, l] of layers.entries()) {
    if (active === index || !l.opacity) continue
    const cards = l.doc.nodes ?? [],
      byId = new Map(cards.map((n) => [n.id, n])),
      ids = new Map(cards.map((n) => [n.id, unique()]))
    idsByFile.set(l.name, ids)
    for (const n of cards) {
      const item = cardView(n, (doc.nodes?.length ?? 0) + nodes.length + 1, false)
      nodes.push({
        ...item,
        data: { ...item.data, sourceDoc: l.doc, sourceBase: prefix(l.name) },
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
  for (const [index, layer] of layers.entries()) {
    const source = idsByFile.get(layer.name)
    if (!source) continue
    for (const n of (index === active ? doc : layer.doc).nodes ?? []) {
      for (const link of n.grovescope?.links ?? []) {
        const target = idsByFile.get(resolveLink(layer.name, link.file))?.get(link.node)
        if (!target || resolveLink(layer.name, link.file) === layer.name) continue
        const origin = source.get(n.id)!
        edges.push({
          id: unique(),
          source: origin,
          target,
          sourceHandle: 'right',
          targetHandle: 'left',
          label: '参照',
          className: 'reference-layer workspace-link',
          style: { strokeDasharray: '4 4', stroke: '#5582bb' },
          selectable: false,
          focusable: false,
          reconnectable: false,
          markerEnd: { type: MarkerType.ArrowClosed, color: '#5582bb' },
        })
      }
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
  auto,
  setAuto,
}: {
  layers: Layer[]
  active: number
  change: (layers: Layer[]) => void
  switchTo: (i: number) => void
  auto: boolean
  setAuto: (v: boolean) => void
  load: (a: Layer[], assets: Assets) => boolean
  dirty: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, report] = useState(''),
    [loading, setLoading] = useState(false)
  const [url, setUrl] = useState(() => new URLSearchParams(location.search).get('github') ?? '')
  const storageKey = 'grovescope.publicFolders'
  function cleanUrl(input: string) {
    githubFolder(input)
    const parsed = new URL(input)
    return parsed.origin + parsed.pathname.replace(/\/+$/, '')
  }
  const [favorites, pin] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
      if (Array.isArray(saved)) return saved.filter(item => {
        try { return typeof item === 'string' && item === cleanUrl(item) } catch { return false }
      })
    } catch { /* browser storage may be disabled */ }
    return []
  })
  const [recent, remember] = useState<string[]>([])
  const [keep, setKeep] = useState(false)
  function saveFavorites(next: string[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      pin(next)
      return true
    } catch { report('お気に入りを保存できません。ブラウザの保存設定を確認してください。') }
  }
  const [remote, setRemote] = useState(Boolean(url))
  const controller = useRef<AbortController | null>(null)
  async function openGithub() {
    if (loading || controller.current) return
    const task = new AbortController()
    controller.current = task
    setLoading(true)
    report('')
    const timer = setTimeout(() => task.abort('timeout'), 60000)
    try {
      const remoteFiles = await githubWorkspace(url, task.signal)
      const result = await readLayers(remoteFiles.files, remoteFiles.config)
      task.signal.throwIfAborted()
      if (!load(result.layers, result.assets)) return
      const path = cleanUrl(url)
      remember(previous => [path,...previous.filter(x => x !== path)].slice(0,8))
      setRemote(false)
      if (result.errors.length) report('読み込み対象外：' + result.errors.join('、'))
      if (keep) {
        setKeep(false)
        if (!saveFavorites([path,...favorites.filter(x => x !== path)])) return
      }
      if (!result.errors.length) dialog.current?.close()
    } catch (err) {
      if (task.signal.reason === 'timeout') report('読み込みがタイムアウトしました')
      else if (!task.signal.aborted)
        report(err instanceof TypeError ? 'GitHub に接続できません。通信環境を確認してください。' : String(err))
    } finally {
      clearTimeout(timer)
      controller.current = null
      setLoading(false)
    }
  }
  useEffect(() => {
    if (!url) return
    dialog.current?.showModal()
    void openGithub()
    return () => controller.current?.abort()
  }, [])
  const picker = getPicker()
  const disk = layers[active]?.disk
  async function direct(fresh: boolean) {
    setLoading(true)
    report('')
    try {
      const dir = fresh && disk ? disk.dir : await getPicker()!.call(window, { mode: 'readwrite' })
      if (fresh) {
        const name = prompt('新規 Canvas 名')
        if (name) {
          const next = await createCanvas(dir, name)
          change([...layers, { ...next, name: prefix(layers[active].name) + next.name }])
        }
        return
      }
      const result = await loadDisk(dir)
      if (!result.layers.length) {
        const name = prompt('開ける Canvas がありません。新規 Canvas 名')
        if (!name) return
        result.layers.push(await createCanvas(dir, name))
      }
      if (load(result.layers, result.assets) && result.errors.length)
        report('読み込み対象外：' + result.errors.join('、'))
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) report(String(e))
    } finally {
      setLoading(false)
    }
  }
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
        const { layers, errors, assets } = await loadFolder(Array.from(input.files))
        if (load(layers, assets))
          report(errors.length ? '読み込み対象外：' + errors.join('、') : '')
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
        onClose={() => { setRemote(false); setKeep(false) }}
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
        {picker && (
          <button disabled={loading} onClick={() => direct(false)}>
            読み書きで開く
          </button>
        )}
        <small>
          設定があれば指定フォルダ、なければ直下の Canvas を開きます。「フォルダを開く」はダウンロード保存です。
        </small>
        <button disabled={loading} aria-expanded={remote} onClick={() => setRemote(!remote)}>
          GitHubから開く
        </button>
        {remote && (
          <form className="stack-form" onSubmit={e => { e.preventDefault(); void openGithub() }}>
            {!loading && <PublicPicker choose={path => { setUrl(path); setKeep(false) }} />}
            <label>
              公開フォルダのURL
              <input type="url" required value={url} disabled={loading}
                placeholder="https://github.com/owner/repo/tree/main/docs"
                onChange={e => { setUrl(e.target.value); setKeep(false) }} />
            </label>
            <small>設定があれば指定先の Canvas と Markdown、なければ直下の Canvas を取得します。変更はダウンロードで保存します。</small>
            <label><input type="checkbox" checked={keep} disabled={loading}
              onChange={e => setKeep(e.target.checked)} />開いたらこのブラウザのお気に入りに保存</label>
            {loading && controller.current ? (
              <button type="button" onClick={() => controller.current?.abort()}>読み込みを中止</button>
            ) : (
              <button className="save" disabled={loading || !url.trim()}>フォルダを読み込む</button>
            )}
            {['お気に入り','最近開いた場所（この画面を再読み込みするまで）'].map((label,i) => {
              const items = i ? recent.filter(path => !favorites.includes(path)) : favorites
              return items.length > 0 && <div key={label}>
                <b>{label}</b>
                {items.map(path => <div key={path}>
                  <button type="button" disabled={loading} style={{whiteSpace:'normal',overflowWrap:'anywhere'}}
                    onClick={() => { setUrl(path); setKeep(false) }}>{path.slice(19)}</button>
                  {i === 1 && <button type="button" disabled={loading}
                    onClick={() => saveFavorites([...favorites,path])}>お気に入りに追加</button>}
                  <button type="button" aria-label={path + ' を削除'} disabled={loading} onClick={() => {
                    if (!i) saveFavorites(favorites.filter(x => x !== path))
                    remember(recent.filter(x => x !== path))
                    if (url && url.split(/[?#]/)[0].replace(/\/+$/, '') === path) setUrl('')
                  }}>削除</button>
                </div>)}
              </div>
            })}
          </form>
        )}
        {disk && (
          <>
            <b>直接保存 · {disk.dir.name}</b>
            <button disabled={loading} onClick={() => direct(true)}>
              新規 Canvas を追加
            </button>
            <label>
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              編集中のファイルを自動保存（2秒後）
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {layers.length > 0 && (
          <>
            <b>編集するファイル</b>
            <select
              disabled={loading}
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
