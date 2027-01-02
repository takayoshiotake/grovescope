import { Explorer } from './Explorer'
import { canLayerReferences, layerReferences } from './canvas/references'
import { MarkdownReader } from './MarkdownReader'
import { prefix } from './workspace'
import { Commands } from './Commands'
import { z } from 'zod'
import { NewRun } from './NewRun'
import { Checks } from './Checks'
import { Links } from './Links'
import { neighborhood } from './neighborhood'
import { relations } from './work'
import { place, commands } from './place'
import { Pages, Sheets } from './Pages'
import { boundaries } from './pages'
declare const __CHECK__: string
declare const __GANTT__: string
import { GeometryFields, type Bounds } from './GeometryFields'
import { GuideMenu, GuideOverlay } from './Guides'
import { alignBox, type Guide, type Axis } from './snap'
import { Files } from './Assets'
import { canvasSource, overwrite, type Assets } from './disk'
import { Layers, overlay, type Layer } from './Layers'
declare const __ROADMAP__: string
import { Shelf } from './Shelf'
import { Bulk } from './Bulk'
import { Styles } from './Tags'
import { impact } from './impact'
import { Impact } from './Impact'
import { Filters } from './Filters'
import { blank, matches } from './filter'
import { DisplaySettings, useSettings } from './Settings'
import { arrange, reparent, insert } from './editing'
import { backup, backupKey, decodeBackup } from './storage'
import { Views, viewGroups, views as modes } from './Views'
import { title, workSummary, analyze, layout, metadata, type Meta } from './work'
import { useMemo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Background,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type NodeChange,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Download,
  FilePlus,
  FileText,
  FolderOpen,
  Group,
  Link2,
  Redo2,
  Trees,
  Type,
  Undo2,
} from 'lucide-react'
import {
  duplicate,
  enclosed,
  read,
  remove,
  write,
  type Card,
  type Document,
  type Line,
  type Side,
} from './canvas/document'
import { useDocument } from './history'
import { cardView, lineView, nodeTypes, type FlowCard } from './graph'
import { Inspector, names } from './Inspector'
import { Editor } from './Editor'
import { ClipboardPaste, Braces, ArrowLeft, ArrowRight } from 'lucide-react'
import './style.css'

const bookmarkContext = z.object({
  version: z.literal(1),
  view: z.string(),
  selectedId: z.string().optional(),
  wbg: z.boolean(),
  search: z.object({
    query: z.string(),
    filter: z.object({ tag: z.string(), owner: z.string(), status: z.string(), ready: z.boolean() }),
  }).optional(),
})

const icons = { text: Type, group: Group, file: FileText, link: Link2 }
const empty: Document = {}
const id = () => crypto.randomUUID()
const endpoints = (c: Connection) => ({
  fromNode: c.source,
  toNode: c.target,
  fromSide: c.sourceHandle as Side,
  toSide: c.targetHandle as Side,
})

function App() {
  const flow = useReactFlow<FlowCard>()
  const history = useDocument(empty)
  const { doc, edit } = history
  const [saved, setSaved] = useState(empty)
  const [name, setName] = useState('Untitled.canvas')
  const [selection, setSelection] = useState<string[]>([])
  const [lines, setLines] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const board = useRef<HTMLElement>(null)
  const firstField = useRef<HTMLTextAreaElement>(null)
  const [firstId, setFirstId] = useState<string>()
  const searchBox = useRef<HTMLInputElement>(null)
  const [clipboard, setClipboard] = useState<Document>({})
  const [childId, setChildId] = useState<string>()
  const [editorStart, setEditorStart] = useState<string | number>('')
  const [editorOrigin, setEditorOrigin] = useState<HTMLTextAreaElement | null>(null)
  const [editor, setEditor] = useState<'json' | 'markdown' | 'text'>()
  const range = useRef(false)
  const offset = useRef(0)
  const dirty = doc !== saved
  const [layers, setLayers] = useState<Layer[]>([])
  const [active, setActive] = useState(0)
  const [assets, setAssets] = useState<Assets>(new Map())
  const [auto, setAuto] = useState(false)
  const [saving, setSaving] = useState(false)
  const [receipt, setReceipt] = useState<{doc: Document; name:string; message:string}>()
  useEffect(() => {
    if (!receipt) return
    if (receipt.doc !== doc || receipt.name !== name) { setReceipt(undefined); return }
    const timer = setTimeout(() => setReceipt(undefined), 4000)
    return () => clearTimeout(timer)
  }, [receipt,doc,name])
  const lock = useRef(false)
  const composing = useRef<EventTarget | null>(null)
  // Making the shell inert during a disk write can blur the active control.
  const saveOrigin = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (saving) return
    const origin = saveOrigin.current
    saveOrigin.current = null
    if (origin?.isConnected && document.activeElement === document.body)
      origin.focus({ preventScroll: true })
  }, [saving])
  const [reading, setReading] = useState<string[]>([])
  const base = prefix(layers[active]?.name ?? '')
  const disk = layers[active]?.disk
  const [showRecovery, setShowRecovery] = useState(false)
  const [recover, setRecover] = useState(() => {
    try {
      return localStorage.getItem(backupKey)
    } catch {
      return null
    }
  })
  useEffect(() => {
    if (!auto || !disk || !dirty || recover || saving || editor || busy) return
    const t = setInterval(() => {
      // An automatic write makes the shell inert and can interrupt IME conversion.
      if (composing.current && composing.current === document.activeElement) return
      if (!document.querySelector('dialog[open]')) void save()
    }, 2000)
    return () => clearInterval(t)
  }, [auto, disk, doc, dirty, recover, saving, editor, busy])
  const otherDirty = layers.some((l, i) => i !== active && l.doc !== l.saved)
  const refs = useMemo(() => overlay(layers, active, doc), [layers, active, doc])
  function switchTo(i: number) {
    const target = layers[i]
    if (!target || active === i) return
    const current = history.latest.current
    setLayers(
      layers.map((l, j) =>
        j === active
          ? { ...l, doc: current, saved, undo: history.snapshot(), opacity: target.opacity }
          : j === i
            ? { ...l, opacity: 0 }
            : l,
      ),
    )
    setActive(i)
    resetMoves()
    history.reset(target.doc, target.undo)
    setSaved(target.saved)
    setName(target.name)
    setView('グラフ')
    setFolds([])
    clearFilters()
    select()
    setError('')
    hasBackup.current = false
    fitVisible()
  }
  const cards = doc.nodes ?? [],
    edges = doc.edges ?? []
  const byId = new Map(cards.map((n) => [n.id, n]))
  const card = selection.length === 1 && !lines.length ? byId.get(selection[0]) : undefined
  const line =
    lines.length === 1 && !selection.length ? edges.find((e) => e.id === lines[0]) : undefined

  const tables = viewGroups[1].items
  const [table, setTable] = useState('アウトライン')
  const [view, setView] = useState('グラフ')
  const [query, setQuery] = useState('')
  const hasBackup = useRef(false)
  const [backupFailed, setBackupFailed] = useState(false)
  const lastBackup = useRef(recover)
  const backupName = useMemo(() => {
    if (!recover) return ''
    try {
      const data = JSON.parse(recover)
      if (typeof data?.name === 'string' && data.name.trim()) return data.name
    } catch {
      // Keep the notification available even if the stored data is damaged.
    }
    return 'ファイル名不明'
  }, [recover])
  function backupUnchanged() {
    if (localStorage.getItem(backupKey) === recover) return true
    setError('復旧データが変更されました。現在の編集をファイルに保存してから再読み込みしてください。')
    return false
  }

  const model = useMemo(() => analyze(doc), [doc])
  const [folds, setFolds] = useState<string[]>([])
  const folded = useMemo(() => new Set(folds), [folds])
  const hidden = useMemo(() => {
    const ids = new Set<string>()
    if (!folded.size) return ids
    for (const { n } of model.rows) {
      const p = model.parent.get(n.id)
      if (p !== undefined && (folded.has(p) || ids.has(p))) ids.add(n.id)
    }
    return ids
  }, [model, folded])
  const [wbg, setWbg] = useState(false)
  const [only, setOnly] = useState(false)
  const [relation, highlight] = useState('')
  const [area, setArea] = useState<{ center: string; depth: number; relation: string }>()
  const views = doc.grovescope?.views ?? []
  type Spot = (typeof views)[number]
  const dialogViews = useRef<HTMLDialogElement>(null)
  const [viewName, setViewName] = useState('')
  const moves = useRef<Spot[]>([])
  const cursor = useRef(-1)
  const duplicateName = views.some((v) => v.name === viewName.trim())
  const [includeSearch, setIncludeSearch] = useState(false)
  const [navigation, setNavigation] = useState({ back: false, forward: false })
  function syncNavigation() {
    setNavigation({ back: cursor.current > 0, forward: cursor.current + 1 < moves.current.length })
  }
  function openBookmark(v: Spot) {
    const result = bookmarkContext.safeParse(v.viewContext)
    const context = result.data
    restoreSpot(v)
    setView(context && modes.includes(context.view) ? context.view : 'グラフ')
    if (context && tables.includes(context.view)) setTable(context.view)
    if (context?.view === '文書' && context.selectedId && byId.has(context.selectedId))
      select([context.selectedId])
    setWbg(context?.wbg ?? false)
    setOnly(false)
    if (context?.search) {
      setQuery(context.search.query)
      setFilter(context.search.filter)
    }
  }
  function resetMoves() {
    moves.current = []
    cursor.current = -1
    syncNavigation()
  }
  function spot(name = ''): Spot {
    return { name, viewport: flow.getViewport(), area, folds }
  }
  function remember() {
    const current = spot()
    if (JSON.stringify(current) === JSON.stringify(moves.current[cursor.current])) return
    moves.current = [...moves.current.slice(0, cursor.current + 1), current].slice(-80)
    cursor.current = moves.current.length - 1
    syncNavigation()
  }
  function restoreSpot(v: Spot) {
    clearFilters()
    setFolds(v.folds)
    setArea(v.area)
    select(v.area && byId.has(v.area.center) ? [v.area.center] : [])
    void flow.setViewport(v.viewport)
  }
  function moveHistory(delta: number) {
    const target = cursor.current + delta,
      v = moves.current[target]
    if (v) {
      cursor.current = target
      syncNavigation()
      restoreSpot(v)
    }
  }
  function writeViews(views: Spot[]) {
    edit((d) => ({ ...d, grovescope: { ...d.grovescope, views } }))
  }
  useEffect(() => {
    const id = requestAnimationFrame(remember)
    return () => cancelAnimationFrame(id)
  }, [area, folds])

  const subset = useMemo(
    () =>
      area && model.byId.has(area.center)
        ? neighborhood(edges, area.center, area.relation, area.depth)
        : undefined,
    [area, model],
  )
  const near = relation && card ? neighborhood(edges, card.id, relation, 1) : undefined
  const scope = !near && wbg && card ? impact(model, card.id) : undefined
  const tracing = scope && scope.ids.size > 1
  const isolated = tracing && only
  const display = useSettings()
  const { snap, orthogonal, overview, dark } = display.settings
  const [menu, setMenu] = useState<{ x: number; y: number }>()
  function tidy() {
    try {
      modify(arrange(doc, selection))
    } catch (err) {
      setError(String(err))
    }
  }
  function attach(parent: string) {
    if (!card) return
    try {
      modify(reparent(doc, card.id, parent || undefined))
    } catch (err) {
      setError(String(err))
    }
  }

  const [compact, setCompact] = useState(false)
  const referenceLayout = useMemo(() => canLayerReferences(doc), [doc])
  const graph = view === 'グラフ'
  const [filter, setFilter] = useState(blank)
  const filtering = Object.values(filter).some(Boolean) || !!query.trim()
  const results = filtering ? cards.filter((n) => matches(n, query, filter, model)) : cards
  const singleHit = filtering && results.length === 1 ? results[0] : undefined
  const editableHit = (graph || view === '文書') && singleHit?.type === 'text' ? singleHit : undefined
  const resultIds = new Set(results.map((n) => n.id))
  // Ordinary searches dim cards without changing edge visibility.
  const readyIds = filter.ready ? resultIds : undefined
  const visible = useMemo(() => (id: string) =>
    subset
      ? subset.ids.has(id)
      : isolated
        ? scope.ids.has(id)
        : readyIds
          ? readyIds.has(id)
          : !hidden.has(id),
    [subset, isolated, scope, readyIds, hidden],
  )
  // Keep the mounted graph stable while searching in Explorer. Reapply the
  // current matches when returning, without dropping off-screen focus targets.
  const graphMatches = graph && filtering ? resultIds : undefined
  const toggleTask = graph && wbg ? update : undefined
  const graphNodes = useMemo(() => [
    ...refs.nodes,
    ...cards.map((n, i) => ({
      ...cardView(
        n,
        i,
        selection.includes(n.id),
        wbg ? workSummary(model, n) : undefined,
        toggleTask && n.grovescope?.task && !model.children.get(n.id)?.length
          ? () => {
              const task = n.grovescope?.task
              const status = task?.status === 'completed' ? 'todo' : 'completed'
              toggleTask(n, { task: { ...task, status } }, false)
            }
          : undefined,
      ),
      hidden: !visible(n.id),
      className:
        n.type +
        (folded.has(n.id) ? ' folded' : '') +
        (near
          ? near.ids.has(n.id)
            ? ' neighbor'
            : ' dim'
          : tracing
            ? scope.before.has(n.id)
              ? ' upstream'
              : scope.after.has(n.id)
                ? ' downstream'
                : n === card
                  ? ''
                  : ' dim'
            : graphMatches && !graphMatches.has(n.id)
              ? ' dim'
              : ''),
    })),
  ], [refs.nodes, cards, selection, wbg, model, toggleTask, visible, folded, near, tracing, scope, card, graphMatches])
  const graphEdges = useMemo(() => [
    ...refs.edges,
    ...(doc.edges ?? []).map((e) => ({
      ...lineView(e, model.byId, lines.includes(e.id)),
      hidden:
        !visible(e.fromNode) ||
        !visible(e.toNode) ||
        !!(isolated && e.grovescope?.type !== 'depends_on'),
      className: near
        ? near.lines.has(e.id)
          ? 'path-edge'
          : 'muted-edge'
        : tracing
          ? scope.ids.has(e.fromNode) &&
            scope.ids.has(e.toNode) &&
            e.grovescope?.type === 'depends_on'
            ? 'path-edge'
            : 'muted-edge'
          : '',
      type: orthogonal ? 'smoothstep' : 'default',
    })),
  ], [refs.edges, doc.edges, model, lines, visible, isolated, near, tracing, scope, orthogonal])
  function fitVisible() {
    requestAnimationFrame(() => {
      const panel = board.current?.querySelector('aside')
      const narrow = window.matchMedia('(max-width:840px)').matches
      const padding = panel
        ? {
            top: '72px' as const,
            left: '18px' as const,
            right: narrow ? ('18px' as const) : (`${panel.offsetWidth + 30}px` as const),
            bottom: narrow ? (`${panel.offsetHeight + 24}px` as const) : ('28px' as const),
          }
        : 0.18
      void flow.fitView({ padding, maxZoom: 1 })
    })
  }
  function clearFilters() {
    setArea(undefined)
    highlight('')
    setFilter(blank)
    setQuery('')
  }
  useEffect(() => {
    if (recover) return
    if (!dirty && !hasBackup.current) return
    hasBackup.current = true
    try {
      const current = localStorage.getItem(backupKey)
      if (current && current !== lastBackup.current) {
        setShowRecovery(false)
        setRecover(current)
        setBackupFailed(false)
        return
      }
      lastBackup.current = backup(localStorage, name, doc)
      setBackupFailed(false)
    } catch {
      setBackupFailed(true)
    }
  }, [dirty, doc, name, recover])
  function modify(next: Document) {
    try {
      if (next.nodes)
        next = {
          ...next,
          nodes: next.nodes.map((n) => {
            const old = byId.get(n.id)
            return old?.grovescope?.locked
              ? { ...n, x: old.x, y: old.y, width: old.width, height: old.height }
              : n
          }),
        }
      read(write(next))
      edit(() => next)
      setError('')
    } catch (err) {
      setError(String(err))
    }
  }
  function update(n: Card, changes: Meta, batch = true) {
    const m = { ...n.grovescope, ...changes }
    if (JSON.stringify(m) === JSON.stringify(n.grovescope ?? {})) return
    const check = metadata.safeParse(m)
    if (!check.success) {
      setError(check.error.issues[0].message)
      return
    }
    setError('')
    edit(
      (d) => ({ ...d, nodes: d.nodes?.map((x) => (x.id === n.id ? { ...x, grovescope: m } : x)) }),
      batch ? n.id + ':meta:' + Object.keys(changes)[0] : undefined,
    )
  }
  function locate(n: Card) {
    setFolds([])
    setView('グラフ')
    select([n.id])
    clearFilters()
    requestAnimationFrame(
      () => void flow.setCenter(n.x + n.width / 2, n.y + n.height / 2, { zoom: 1 }),
    )
  }
  function jumpToNode(n: Card) {
    locate(n)
    requestAnimationFrame(() => {
      const target = board.current?.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(n.id)}"]`,
      )
      target?.focus({ preventScroll: true })
    })
  }
  function branch(sibling = false) {
    if (!card) return
    const parent = sibling ? model.parent.get(card.id) : card.id
    const n: Card = {
      id: id(),
      type: 'text',
      text: '',
      x: sibling ? card.x : card.x + card.width + 100,
      y: sibling ? card.y + card.height + 40 : card.y,
      width: 236,
      height: 136,
    }
    while (cards.some((c) => Math.abs(c.x - n.x) < 100 && Math.abs(c.y - n.y) < 135)) n.y += 176
    const next: Line[] = parent
      ? [...edges, { id: id(), fromNode: parent, toNode: n.id, grovescope: { type: 'contains' } }]
      : edges
    edit((d) => ({ ...d, nodes: [...cards, n], edges: next }))
    locate(n)
    focus()
  }
  function select(nodes: string[] = [], edges: string[] = []) {
    setOnly(false)
    setMenu(undefined)
    setSelection(nodes)
    setLines(edges)
  }
  function replace(next: Document, filename: string) {
    if (
      (otherDirty || history.latest.current !== saved) &&
      !confirm('全ファイルの未保存の変更を破棄しますか？')
    )
      return false
    setLayers([])
    setAssets(new Map())
    setAuto(false)
    setActive(0)
    hasBackup.current = false
    setFolds([])
    setView('グラフ')
    clearFilters()
    resetMoves()
    history.reset(next)
    setSaved(next)
    select()
    setError('')
    setName(filename)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (next.nodes?.length) void flow.fitView({ padding: 0.18, maxZoom: 1 })
        else void flow.setViewport({ x: 0, y: 0, zoom: 1 })
      }),
    )
    return true
  }
  async function open(f?: File) {
    if (!f || busy || lock.current || editor || document.querySelector('dialog[open]')) return
    setBusy(true)
    try {
      replace(read(await canvasSource(f)), f.name)
    } catch (err) {
      setError('開けませんでした。' + String(err))
    } finally {
      setBusy(false)
    }
  }
  async function save(copy = false) {
    if (lock.current || busy) return
    history.finish()
    try {
      const source = write(doc)
      read(source)
      if (disk && !copy) {
        lock.current = true
        const origin = document.activeElement
        saveOrigin.current = origin instanceof HTMLElement && origin !== document.body ? origin : null
        setSaving(true)
        try {
          await overwrite(disk, name.slice(base.length), source)
          setReceipt({doc,name,message:'上書き保存しました'})
          setSaved(doc)
          setError('')
        } finally {
          lock.current = false
          setSaving(false)
        }
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([source], { type: 'application/json' }))
      const filename = name.slice(prefix(name).length)
      link.download = /[.]canvas$/i.test(filename) ? filename : filename + '.canvas'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      setError('')
      setReceipt({doc,name,message:'ダウンロードを開始しました'})
      if (!disk) setSaved(doc)
    } catch (err) {
      setAuto(false)
      setReceipt(undefined)
      const reason = err instanceof DOMException && err.name === 'AbortError'
        ? '保存をキャンセルしました。'
        : '保存できません。' + (err instanceof Error ? err.message : String(err))
      setError(reason + (disk && !copy ? ' 編集内容は画面に残っています。' : ''))
    }
  }
  useEffect(() => {
    if (!recover && !location.search && matchMedia('(min-width: 851px) and (pointer: fine)').matches &&
        document.activeElement === document.body) firstField.current?.focus({ preventScroll: true })
  }, [])

  const firstNote = firstId && cards.length === 1 && cards[0].type === 'text' && cards[0].id === firstId ? cards[0] : undefined
  function focus() {
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('aside textarea, aside input')?.focus(),
    )
  }
  function add(type: Card['type'], point?: { x: number; y: number }, firstText?: string) {
    clearFilters()
    const r = board.current!.getBoundingClientRect()
    const width = type === 'group' ? 430 : 236,
      height = type === 'group' ? 295 : 136
    const pos =
      point ?? flow.screenToFlowPosition({ x: r.left + r.width * 0.42, y: r.top + r.height * 0.47 })
    const n = {
      id: id(),
      type,
      width,
      height,
      x: Math.round(pos.x - width / 2),
      y: Math.round(pos.y - height / 2),
      ...{ text: { text: firstText ?? '' }, file: { file: '' }, link: { url: '' }, group: { label: '' } }[type],
    } as Card
    while (cards.some((c) => c.x === n.x && c.y === n.y)) {
      n.x += 28
      n.y += 28
    }
    if (firstText !== undefined) {
      setFirstId(n.id)
      edit(d => ({ ...d, nodes: [...(d.nodes ?? []), n] }), n.id + ':text')
      return
    }
    edit((d) => ({ ...d, nodes: type === 'group' ? [n, ...cards] : [...cards, n] }))
    select([n.id])
    focus()
  }
  function copyNodes() {
    setClipboard(duplicate(doc, new Set(selection), 0))
    offset.current = 0
  }
  function pasteNodes() {
    if (!clipboard.nodes?.length) return
    clearFilters()
    offset.current += 26
    const copy = duplicate(clipboard, new Set(clipboard.nodes.map((n) => n.id)), offset.current)
    edit((d) => ({ ...d, nodes: [...cards, ...copy.nodes], edges: [...edges, ...copy.edges] }))
    select(copy.nodes.map((n) => n.id))
  }
  function del() {
    if (!selection.length && !lines.length) return
    if (selection.some((id) => !visible(id))) return
    edit((d) => remove(d, new Set(selection), new Set(lines)))
    select()
  }
  const editedCard = childId === undefined ? card : byId.get(childId)
  function patch(key: string, value: string | undefined, node = card) {
    const target = node ?? line!
    edit(
      (d) =>
        node
          ? { ...d, nodes: d.nodes?.map((n) => (n.id === node.id ? { ...n, [key]: value } : n)) }
          : { ...d, edges: d.edges?.map((e) => (e.id === target.id ? { ...e, [key]: value } : e)) },
      target.id + ':' + key,
    )
  }
  function reorder(front: boolean) {
    const rest = cards.filter((n) => n !== card)
    edit((d) => ({ ...d, nodes: front ? [...rest, card!] : [card!, ...rest] }))
  }
  const [marks, mark] = useState<Guide[]>([])
  const [alt, setAlt] = useState(false)
  const guideProps = {
    guides: doc.grovescope?.guides ?? [],
    update: (guides: Guide[], key?: string) => {
      if (!display.settings.showGuides) display.set({ ...display.settings, showGuides: true })
      edit((d) => ({ ...d, grovescope: { ...d.grovescope, guides } }), key)
    },
  }
  useEffect(() => {
    const key = (e: KeyboardEvent | PointerEvent) => setAlt(e.altKey)
    const end = () => {
      mark(previous => previous.length ? [] : previous)
    }
    const blur = () => {
      end()
      setAlt(false)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('pointermove', key, true)
    window.addEventListener('blur', blur)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('pointermove', key, true)
      window.removeEventListener('blur', blur)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [])
  const pages = doc.grovescope?.pages ?? []
  const shown = display.settings.showGuides ? guideProps.guides : []
  function followers(n: Card) {
    const descendants = new Set([n.id])
    for (const r of model.rows)
      if (descendants.has(model.parent.get(r.n.id) ?? n.id) && model.parent.has(r.n.id))
        descendants.add(r.n.id)
    descendants.delete(n.id)
    return new Set([
      ...(n.type === 'group' ? enclosed(n, cards) : []),
      ...cards.filter((x) => descendants.has(x.id)),
    ])
  }
  function setGeometry(n: Card, b: Bounds) {
    const children = followers(n)
    const dx = b.x - n.x,
      dy = b.y - n.y
    if (!dx && !dy && n.width === b.width && n.height === b.height) return
    modify({
      ...doc,
      nodes: cards.map((c) =>
        c === n ? { ...c, ...b } : children.has(c) ? { ...c, x: c.x + dx, y: c.y + dy } : c,
      ),
    })
  }
  function move(changes: NodeChange<FlowCard>[]) {
    const next = new Map(byId)
    const moved = new Set(changes.filter((c) => c.type === 'position').map((c) => c.id))
    for (const c of changes) {
      if (c.type !== 'position' && c.type !== 'dimensions') continue
      const n = next.get(c.id)
      if (!n) continue
      if (c.type === 'dimensions' && c.dimensions && c.setAttributes) {
        next.set(n.id, {
          ...n,
          width: Math.round(c.dimensions.width),
          height: Math.round(c.dimensions.height),
        })
      }
      if (c.type === 'position' && c.position) {
        const x = Math.round(c.position.x),
          y = Math.round(c.position.y)
        if (n.x === x && n.y === y) continue
        if (c.dragging !== undefined && (n.type === 'group' || model.children.get(n.id)?.length)) {
          for (const child of followers(n)) {
            if (moved.has(child.id)) continue
            moved.add(child.id)
            next.set(child.id, { ...child, x: child.x + x - n.x, y: child.y + y - n.y })
          }
        }
        next.set(n.id, { ...n, x, y })
      }
    }
    const size = changes.find((c) => c.type === 'dimensions' && c.setAttributes)
    const drag = changes.find((c) => c.type === 'position' && c.dragging !== undefined)
    const action = size ?? drag
    if (action && 'id' in action && byId.has(action.id) && !alt) {
      const old = byId.get(action.id)!,
        box = next.get(action.id)!
      const axes: Partial<Record<Axis, 1 | -1>> = {}
      if (size) {
        moved.add(box.id)
        if (box.width !== old.width) axes.x = box.x !== old.x ? -1 : 1
        if (box.height !== old.height) axes.y = box.y !== old.y ? -1 : 1
      }
      const others = [
        ...cards.filter((n) => visible(n.id) && !moved.has(n.id)),
        ...refs.nodes.map((n) => n.data.card),
      ]
      const { result, lines } = alignBox(
        box,
        others,
        [...shown, ...pages.filter((p) => !p.hidden).flatMap(boundaries)],
        flow.getZoom(),
        display.settings,
        size ? axes : undefined,
      )
      if (size) next.set(box.id, { ...box, ...result })
      else
        for (const id of moved) {
          const n = next.get(id)
          if (n) next.set(id, { ...n, x: n.x + result.x - box.x, y: n.y + result.y - box.y })
        }
      mark(
        (
          action.type === 'position'
            ? action.dragging
            : action.type === 'dimensions' && action.resizing
        )
          ? lines
          : [],
      )
    } else if (action) mark([])
    if (cards.some((n) => next.get(n.id) !== n))
      edit(
        (d) => ({ ...d, nodes: cards.map((n) => (n.grovescope?.locked ? n : next.get(n.id)!)) }),
        'drag',
      )
  }
  function step(redo = false) {
    history.step(redo)
    select()
  }
  useEffect(() => {
    document.title = (dirty ? '● ' : '') + name + ' — Grovescope'
    function before(e: BeforeUnloadEvent) {
      if (dirty || otherDirty || lock.current) e.preventDefault()
    }
    function keys(e: KeyboardEvent) {
      if (lock.current || busy) {
        if ((e.ctrlKey || e.metaKey) && ['s', 'o'].includes(e.key.toLowerCase())) e.preventDefault()
        return
      }
      if (e.isComposing || (composing.current && composing.current === e.target)) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          e.stopPropagation()
        }
        return
      }
      if (editor || document.querySelector('dialog[open]')) return
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('aside textarea,aside input') &&
        e.key === 'Escape' &&
        card &&
        graph
      ) {
        e.preventDefault()
        board.current?.focus()
        return
      }
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 's') {
        e.preventDefault()
        save()
        return
      }
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select')) return
      if (
        graph &&
        card &&
        !mod && !e.altKey && !e.shiftKey &&
        (k === 'tab' || k === 'enter') &&
        !(e.target instanceof HTMLElement && e.target.closest('button,aside,a,summary,[contenteditable]'))
      ) {
        e.preventDefault()
        branch(k === 'enter')
        return
      }
      if (
        graph &&
        !mod &&
        !e.altKey &&
        selection.length &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) &&
        !(e.target instanceof HTMLElement && e.target.closest('aside,button'))
      ) {
        e.preventDefault()
        e.stopImmediatePropagation()
        const step = e.shiftKey ? 10 : 1
        modify(
          place(
            doc,
            selection,
            {
              dx: e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
              dy: e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0,
            },
            followers,
          ),
        )
        return
      }
      if (!graph && (!mod || !['z', 'y', 'o'].includes(k))) return
      if (k === 'escape') {
        if (menu) setMenu(undefined)
        else select()
      }
      if (graph && card?.type === 'text' && k === 'f2') {
        e.preventDefault()
        setEditor('markdown')
      }
      if (mod && (e.altKey || (e.ctrlKey && e.metaKey) || (e.shiftKey && k !== 'z'))) return
      if (graph && mod && k === 'd' && selection.length) {
        clearFilters()
        e.preventDefault()
        const copy = duplicate(doc, new Set(selection), 26)
        edit((d) => ({ ...d, nodes: [...cards, ...copy.nodes], edges: [...edges, ...copy.edges] }))
        select(copy.nodes.map((n) => n.id))
      }
      if (!mod && !e.altKey && !e.shiftKey && ['delete', 'backspace'].includes(k)) {
        if (e.target instanceof Element && e.target.closest('button,a,summary,[contenteditable]')) return
        e.preventDefault()
        del()
      }
      if (!mod) return
      if (k === 'z' || k === 'y') {
        e.preventDefault()
        step(e.shiftKey || k === 'y')
      }
      if (k === 'a') {
        e.preventDefault()
        select(results.filter((n) => visible(n.id)).map((n) => n.id))
      }
      if (k === 'o') {
        e.preventDefault()
        file.current?.click()
      }
      if (k === 'c' && selection.length) {
        e.preventDefault()
        copyNodes()
      }
      if (k === 'v' && clipboard.nodes?.length) {
        e.preventDefault()
        pasteNodes()
      }
    }
    window.addEventListener('keydown', keys, true)
    window.addEventListener('beforeunload', before)
    window.addEventListener('pointerup', history.finish)
    return () => {
      window.removeEventListener('keydown', keys, true)
      window.removeEventListener('beforeunload', before)
      window.removeEventListener('pointerup', history.finish)
    }
  })
  return (
    <Files.Provider
      value={{
        dir: disk?.dir,
        base,
        view: path => setReading(stack => stack.at(-1) === path ? stack : [...stack, path]),
        assets,
        add: (path, file) => setAssets((a) => new Map(a).set(base + path, file)),
      }}
    >
      <div
        inert={saving}
        className="shell"
        onCompositionStartCapture={e => { composing.current = e.target }}
        onCompositionEndCapture={() => { composing.current = null }}
        onBlur={e => {
          if (composing.current === e.target) composing.current = null
          history.finish()
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          if (e.dataTransfer.files.length)
            void open(e.dataTransfer.files[0])
        }}
      >
        <header inert={busy}>
          <div className="brand">
            <Trees />
            <span>Grovescope</span>
          </div>
          <input
            className="filename"
            readOnly={!!layers.length}
            aria-label="ファイル名"
            value={name}
            onChange={(ev) => setName(ev.target.value)}
          />
          <span className="dot" role="status" title={dirty ? '未保存の変更があります' : '変更なし'}>
            {dirty && (
              <>
                ● <span>未保存</span>
              </>
            )}
          </span>
          <input
            hidden
            ref={file}
            type="file"
            accept=".canvas,.json"
            onChange={(e) => {
              void open(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <button title="開く" onClick={() => file.current?.click()}>
            <FolderOpen />
            <span>開く</span>
          </button>
          <button title="保存" className="save" onClick={() => save()}>
            <Download />
            <span>{saving ? '保存中…' : disk ? '上書き保存' : '保存'}</span>
          </button>
          <Commands label="ファイル操作">
            <button title="新規" onClick={() => replace(empty, 'Untitled.canvas')}>
              <FilePlus /> 新規
            </button>
            {disk && <button onClick={() => save(true)}>コピーを保存</button>}
            <NewRun doc={doc} name={name} />
            <Shelf doc={doc} name={name} open={replace} />
            {graph && (
              <Pages
                doc={doc}
                selected={cards.filter((n) => selection.includes(n.id))}
                apply={modify}
              />
            )}
            <button title="Raw JSON" onClick={() => setEditor('json')}>
              <Braces />
              <span>Raw JSON</span>
            </button>
          </Commands>
          <Layers
            auto={auto}
            setAuto={setAuto}
            layers={layers}
            active={active}
            dirty={dirty}
            switchTo={switchTo}
            change={(a) => {
              setLayers(a)
              if (a.some((l, i) => !!l.opacity !== !!layers[i].opacity)) fitVisible()
            }}
            load={(a, files) => {
              if (!replace(a[0].doc, a[0].name)) return false
              setLayers(a)
              setAssets(files)
              return true
            }}
          />
          <DisplaySettings {...display} />
        </header>
        <dialog className="bookmarks" ref={dialogViews} aria-label="ブックマーク" onClose={() => { setIncludeSearch(false); setViewName('') }}>
          <h3>ブックマーク</h3>
          <p>現在のビュー　{view === '文書' ? 'エクスプローラー' : view}{graph && wbg && '（作業情報）'}</p>
          <label htmlFor="bookmark-name">ブックマーク名</label>
          <input
            id="bookmark-name"
            aria-invalid={duplicateName}
            aria-describedby={duplicateName ? 'bookmark-error' : undefined}
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
          />
          <div id="bookmark-error" role="status" className="danger">
            {duplicateName && '同じ名前のブックマークがあります。別の名前を入力してください。'}
          </div>
          <p><label>
            <input type="checkbox" checked={includeSearch}
              onChange={(e) => setIncludeSearch(e.target.checked)} />
            検索語・絞り込みも保存（担当者名などがファイルに残ります）
          </label></p>
          <button
            disabled={!viewName.trim() || duplicateName}
            onClick={() => {
              writeViews([...views, {
                ...spot(viewName.trim()),
                viewContext: {
                  version: 1, view, wbg,
                  ...(view === '文書' && card ? { selectedId: card.id } : {}),
                  ...(includeSearch ? { search: { query, filter } } : {}),
                },
              }])
              setViewName('')
              dialogViews.current?.close()
            }}
          >
            ブックマークを保存
          </button>
          {views.map((v, i) => (
            <p className="bookmark-entry" key={i}>
              <button
                onClick={() => {
                  openBookmark(v)
                  dialogViews.current?.close()
                }}
              >
                {v.name}
              </button>
              <button aria-label={`「${v.name}」を削除`} onClick={() => writeViews(views.filter((x) => x !== v))}>削除</button>
            </p>
          ))}
          <button onClick={() => dialogViews.current?.close()}>閉じる</button>
        </dialog>
        <div className="command-area" inert={busy}>
          <div className="tools">
            <select
              aria-label="ビュー"
              value={tables.includes(view) ? 'テーブル' : view}
              onChange={(e) => {
                const next = e.target.value
                if (next === 'グラフ' && view === '文書' && card && resultIds.has(card.id)) {
                  setFolds([])
                  requestAnimationFrame(() => void flow.setCenter(card.x + card.width / 2, card.y + card.height / 2, { zoom: 1 }))
                }
                if (next !== '文書' && next !== 'グラフ') select()
                setView(next === 'テーブル' ? table : next)
              }}
            >
              <option>グラフ</option>
              <option value="文書">エクスプローラー</option>
              <option>テーブル</option>
              <option>カンバン</option>
              <option>ガント</option>
              <optgroup label="確認"><option>要確認</option><option>俯瞰</option></optgroup>
            </select>
            {tables.includes(view) && (
              <select aria-label="表の形式" value={view} onChange={e => {
                setTable(e.target.value)
                setView(e.target.value)
              }}>
                {tables.map(t => <option key={t}>{t}</option>)}
              </select>
            )}
            <button title="ブックマークを管理" onClick={() => dialogViews.current?.showModal()}>
              ブックマーク
            </button>
            <button title="元に戻す" disabled={!history.canUndo} onClick={() => step()}>
              <Undo2 />
            </button>
            <button title="やり直す" disabled={!history.canRedo} onClick={() => step(true)}>
              <Redo2 />
            </button>
            {graph && (
              <button
                className="wbg-switch"
                aria-label="作業情報（WBG）"
                aria-pressed={wbg}
                title="作業の進捗と依存状況をグラフに表示"
                onClick={() => {
                  setOnly(false)
                  setWbg(!wbg)
                }}
              >
                作業情報（WBG）
              </button>
            )}
            <input
              ref={searchBox}
              aria-keyshortcuts={editableHit ? 'F2' : undefined}
              title={editableHit
                ? (graph ? 'Enter で検索結果に移動、F2 で本文を編集' : 'F2 で本文を編集')
                : graph && singleHit ? 'Enter で検索結果に移動' : undefined}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || composing.current === e.target) return
                if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return
                if (view === '文書' && filtering && e.key === 'ArrowDown') {
                  const first = document.querySelector<HTMLButtonElement>('#explorer-nav:not([hidden]) [data-row-id]')
                  if (first) {
                    e.preventDefault()
                    first.focus()
                  }
                  return
                }
                if (editableHit && e.key === 'F2') {
                  e.preventDefault()
                  select([editableHit.id])
                  setEditorStart(query.trim())
                  setEditor('markdown')
                } else if (graph && singleHit && e.key === 'Enter') {
                  e.preventDefault()
                  jumpToNode(singleHit)
                }
              }}
              type="search"
              aria-label="検索"
              placeholder="検索"
              value={query}
              onChange={(e) => {
                if (filter.ready) select()
                setQuery(e.target.value)
              }}
            />
            {graph && (wbg || filter.ready) && (
              <button
                aria-pressed={filter.ready}
                onClick={() => {
                  select()
                  setFilter({ ...filter, ready: !filter.ready })
                  fitVisible()
                }}
              >
                着手可のみ
              </button>
            )}
            <Bulk
              doc={doc}
              list={
                graph && selection.length ? results.filter((n) => selection.includes(n.id)) : results
              }
              apply={modify}
            />
            <Filters
              doc={doc}
              filter={filter}
              set={(v) => {
                select()
                setFilter(v)
              }}
              active={filtering}
              reset={() => {
                clearFilters()
                if (filter.ready && graph) fitVisible()
              }}
              apply={modify}
              count={results.length}
            />
            {graph && filtering && !results.length && <span role="status">該当なし</span>}
            {graph && filtering && results.length > 0 && (
              <select
                aria-label="検索結果"
                value=""
                onChange={(e) => {
                  const node = byId.get(e.target.value)!
                  jumpToNode(node)
                }}
              >
                <option disabled value="">
                  {results.length} 件
                </option>
                {results.map((n) => (
                  <option value={n.id} key={n.id}>
                    {title(n)}
                  </option>
                ))}
              </select>
            )}
            {graph && (
              <Commands label="配置・移動">
                <button title="表示履歴を戻る" disabled={!navigation.back} onClick={() => moveHistory(-1)}>
                  <ArrowLeft /> 表示を戻る
                </button>
                <button title="表示履歴を進む" disabled={!navigation.forward} onClick={() => moveHistory(1)}>
                  表示を進む <ArrowRight />
                </button>
                <GuideMenu {...guideProps} />
                <button
                  onClick={() => {
                    try {
                      modify(layout(doc))
                      requestAnimationFrame(() => void flow.fitView({ padding: 0.15 }))
                    } catch (err) {
                      setError(String(err))
                    }
                  }}
                >
                  整列
                </button>
                {referenceLayout && (
                  <button onClick={() => {
                    try {
                      const next = layerReferences(doc)
                      if (!confirm('図全体の位置と線の接続辺を変更します。参照を左から右に並べますか？')) return
                      modify(next)
                      requestAnimationFrame(() => void flow.fitView({ padding: 0.15 }))
                    } catch (err) {
                      setError(String(err))
                    }
                  }}>
                    参照を左から右へ
                  </button>
                )}
              </Commands>
            )}
            {graph && card && !!model.children.get(card.id)?.length && (
              <button
                onClick={() =>
                  setFolds(
                    folded.has(card.id)
                      ? folds.filter((x) => x !== card.id)
                      : [...folds, card.id],
                  )
                }
              >
                {folded.has(card.id) ? '展開' : '折り畳む'}
              </button>
            )}
            {model.cycles.size > 0 && (
              <span className="danger">
                依存循環 · {[...model.cycles].map((x) => title(byId.get(x)!)).join('、')}
              </span>
            )}
          </div>
          {recover && (
            <section className="restore-bar" aria-label="復旧データ">
              <button className="restore-toggle" aria-expanded={showRecovery}
                onClick={() => setShowRecovery(!showRecovery)}>
                復旧候補
                {dirty && <strong role="status" className="danger">自動保存は停止中</strong>}
                <span aria-hidden="true">{showRecovery ? '▲' : '▼'}</span>
              </button>
              <span role="status">
                復旧候補　<bdi>{backupName}</bdi>
                {dirty && <strong className="danger">　復旧待ちのため自動保存停止中</strong>}
              </span>
              <button
                onClick={() => {
                  try {
                    const r = decodeBackup(recover)
                    const recovered = r.doc
                    if ((dirty || otherDirty) && !confirm(`現在の未保存の変更を破棄して「${backupName}」を復旧しますか？`))
                      return
                    if (!backupUnchanged()) return
                    setLayers([])
                    setAssets(new Map())
                    setAuto(false)
                    setActive(0)
                    resetMoves()
                    lastBackup.current = recover
                    history.reset(recovered)
                    setSaved({})
                    setName(r.name)
                    setError('')
                    select()
                    clearFilters()
                    setFolds([])
                    setView('グラフ')
                    setRecover(null)
                    requestAnimationFrame(() => {
                      board.current?.focus({ preventScroll: true })
                      void flow.fitView()
                    })
                  } catch {
                    setError('復旧データを読み込めません')
                  }
                }}
              >
                前回を復旧
              </button>
              <button
                onClick={() => {
                  const after = auto && disk
                    ? '現在のファイル「' + name + '」の自動保存を再開します。'
                    : '元のファイルは残ります。'
                  if (!confirm(`「${backupName}」の復旧データを削除しますか？ ${after}`)) return
                  try {
                    if (!backupUnchanged()) return
                    localStorage.removeItem(backupKey)
                    lastBackup.current = null
                    setRecover(null)
                    const editor = board.current?.querySelector<HTMLElement>('aside #primary')
                    if (editor?.getClientRects().length && !editor.closest('[inert]')) editor.focus()
                    else board.current?.focus({ preventScroll: true })
                  } catch {
                    setError('復旧データを削除できませんでした')
                  }
                }}
              >
                復旧データを破棄
              </button>
            </section>
          )}
        </div>
        <Styles.Provider value={doc.tagStyles}>
          <main tabIndex={-1} ref={board} inert={busy}>
            <div className={compact ? 'canvas compact' : 'canvas'} inert={!graph}>
              <ReactFlow<FlowCard>
                snapToGrid={snap && !alt}
                snapGrid={[display.settings.grid, display.settings.grid]}
                onSelectionStart={() => {
                  range.current = true
                  select()
                }}
                onSelectionEnd={() => {
                  range.current = false
                }}
                onNodeContextMenu={(ev, n) => {
                  ev.preventDefault()
                  select([n.id])
                  setMenu({
                    x: Math.min(ev.clientX, innerWidth - 180),
                    y: Math.max(0, Math.min(ev.clientY, innerHeight - 230)),
                  })
                }}
                colorMode={dark ? 'dark' : 'light'}
                nodeTypes={nodeTypes}
                onMoveEnd={() => remember()}
                onMove={(_, v) => setCompact(v.zoom < 0.52)}
                nodes={graphNodes}
                edges={graphEdges}
                connectionMode={ConnectionMode.Loose}
                deleteKeyCode={null}
                minZoom={0.1}
                elevateNodesOnSelect={false}
                onNodesChange={(changes) => {
                  if (range.current) {
                    const ids = new Set(selection)
                    for (const c of changes)
                      if (c.type === 'select') {
                        if (c.selected) ids.add(c.id)
                        else ids.delete(c.id)
                      }
                    setSelection([...ids])
                    setLines([])
                  }
                  move(changes)
                }}
                onNodeClick={(ev, n) =>
                  select(
                    ev.shiftKey || ev.metaKey || ev.ctrlKey
                      ? selection.includes(n.id)
                        ? selection.filter((x) => x !== n.id)
                        : [...selection, n.id]
                      : [n.id],
                  )
                }
                onEdgeClick={(_, e) => select([], [e.id])}
                onNodeDoubleClick={(_, n) => {
                  if (n.data.card.type === 'text') {
                    select([n.id])
                    setEditor('markdown')
                  } else focus()
                }}
                onPaneClick={() => select()}
                onConnect={(c) =>
                  edit((d) => ({ ...d, edges: [...edges, { id: id(), ...endpoints(c) }] }))
                }
                onReconnect={(old, c) =>
                  modify({
                    ...doc,
                    edges: edges.map((e) => (e.id === old.id ? { ...e, ...endpoints(c) } : e)),
                  })
                }
                zoomOnDoubleClick={false}
                onDoubleClick={(e) => {
                  if ((e.target as HTMLElement).classList.contains('react-flow__pane'))
                    add('text', flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
                }}
              >
                <Sheets pages={pages} />
                <GuideOverlay {...guideProps} guides={shown} marks={marks} />
                <Background
                  gap={display.settings.grid}
                  size={1.1}
                  color={dark ? '#43544d' : '#c1cdc6'}
                />
                {overview && <MiniMap pannable zoomable />}
                <Controls showInteractive={false} />
              </ReactFlow>
              {menu && card && (
                <div
                  className="popup"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setMenu(undefined)
                  }}
                  onClick={() => setMenu(undefined)}
                >
                  <div className="context" style={{ left: menu.x, top: menu.y }}>
                    {card.type === 'text' && (
                      <button onClick={() => setEditor('markdown')}>本文を編集</button>
                    )}
                    <button onClick={() => branch()}>子を追加</button>
                    <button onClick={() => branch(true)}>兄弟を追加</button>
                    <button onClick={copyNodes}>ノードをコピー</button>
                    <button className="danger" onClick={del}>
                      ノードを削除
                    </button>
                  </div>
                </div>
              )}
              <nav aria-label="ノードの作成">
                {area && (
                  <button
                    onClick={() => {
                      setArea(undefined)
                      highlight('')
                      fitVisible()
                    }}
                  >
                    全体に戻る
                  </button>
                )}
                {(Object.keys(icons) as Card['type'][]).map((t) => {
                  const Icon = icons[t]
                  return (
                    <button key={t} title={names[t]} onClick={() => add(t)}>
                      <Icon />
                      <span>{names[t]}</span>
                    </button>
                  )
                })}
                <i />
                <button title="貼り付け" disabled={!clipboard.nodes?.length} onClick={pasteNodes}>
                  <ClipboardPaste />
                  <span>貼り付け</span>
                </button>
              </nav>
              {(!cards.length || firstNote) && !refs.nodes.length && (
                <section className="welcome">
                  <Trees size={32} />
                  <h1>最初のメモを置く</h1>
                  <textarea ref={firstField} aria-label="最初のメモ" rows={2}
                    placeholder="ここに一行書く" value={firstNote?.text ?? ''}
                    onChange={e => {
                      const text = e.currentTarget.value
                      if (firstNote) {
                        edit(d => ({ ...d, nodes: text
                          ? d.nodes?.map(n => n.id === firstNote.id ? { ...n, text } : n)
                          : d.nodes?.filter(n => n.id !== firstNote.id) }), firstNote.id + ':text')
                      } else if (text) add('text', undefined, text)
                    }}
                    onBlur={() => setFirstId(undefined)}
                    onKeyDown={e => {
                      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || composing.current === e.target) return
                      if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                        e.preventDefault()
                        if (firstNote) select([firstNote.id])
                        board.current?.focus({preventScroll:true})
                      }
                    }}
                  />
                  <p>Enter でグラフへ · Shift + Enter で改行</p>
                  {!firstNote && <details className="sample-options">
                    <summary>サンプルで試す</summary>
                    <div role="group" aria-label="サンプル">
                      <button onClick={() => replace(read(__ROADMAP__), 'grovescope-history.canvas')}>
                        開発マップを開く
                      </button>
                      <button
                        onClick={() => {
                          if (replace(read(__CHECK__), 'release-check.canvas')) setWbg(true)
                        }}
                      >
                        リリース点検を試す
                      </button>
                      <button
                        onClick={() => {
                          if (replace(read(__GANTT__), 'gantt-plan.canvas')) setView('ガント')
                        }}
                      >
                        ガントを試す
                      </button>
                    </div>
                  </details>}
                </section>
              )}
              {(selection.length > 0 || line) && (
                <Inspector
                  key={card?.id ?? line?.id}
                  tools={
                    <>
                      {card && (
                        <Checks
                          card={card}
                          enabled={
                            !model.children.get(card.id)?.length &&
                            !model.cycles.has(card.id) &&
                            !model.waiting(card).length
                          }
                          save={(task) => update(card, { task }, false)}
                        />
                      )}
                      {card && (
                        <Links
                          toggle={(layer) => {
                            setLayers(
                              layers.map((l) =>
                                l === layer ? { ...l, opacity: l.opacity ? 0 : 40 } : l,
                              ),
                            )
                            fitVisible()
                          }}
                          layers={layers}
                          active={active}
                          card={card}
                          save={(links) => update(card, { links })}
                          jump={(i, n) => {
                            switchTo(i)
                            jumpToNode(n)
                          }}
                        />
                      )}
                      {card && (
                        <label>
                          関係を強調
                          <select
                            value={relation}
                            onChange={(e) => {
                              highlight(e.target.value)
                              if (area && card.id === area.center) {
                                setArea({ ...area, relation: e.target.value || 'all' })
                                fitVisible()
                              }
                              setOnly(false)
                            }}
                          >
                            <option value="">解除</option>
                            <option value="all">すべて</option>
                            {Object.entries(relations).map(([k, t]) => (
                              <option key={k} value={k}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {card && (
                        <label>
                          展開深度
                          <select
                            value={area?.center === card.id ? area.depth : 0}
                            onChange={(e) => {
                              const depth = Number(e.target.value)
                              setArea(
                                depth
                                  ? { center: card.id, depth, relation: relation || 'all' }
                                  : undefined,
                              )
                              setOnly(false)
                              setFolds([])
                              fitVisible()
                            }}
                          >
                            <option value={0}>全体</option>
                            {[1, 2, 3, 4, 5, 10].map((i) => (
                              <option key={i} value={i}>
                                {i}段
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      {selection.length > 0 && (
                        <details>
                          <summary>
                            配置と固定{card?.grovescope?.locked ? '（固定中）' : ''}
                          </summary>
                          <small>固定中または最初に選んだノードが基準です。</small>
                          <div className="geometry-fields">
                            {commands.map((op, i) => (
                              <button
                                key={op}
                                style={{ gridColumn: 'auto' }}
                                disabled={
                                  selection.length < (i >= 10 ? 1 : i === 6 || i === 7 ? 3 : 2)
                                }
                                onClick={() => modify(place(doc, selection, op, followers))}
                              >
                                {op}
                              </button>
                            ))}
                          </div>
                        </details>
                      )}
                      {card && !card.grovescope?.locked && (
                        <GeometryFields card={card} apply={(b) => setGeometry(card, b)} />
                      )}
                      {card && (
                        <details>
                          <summary>階層と配置</summary>
                          <label>
                            親ノード
                            <select
                              value={model.parent.get(card.id) ?? ''}
                              onChange={(e) => attach(e.target.value)}
                            >
                              <option value="">ルート</option>
                              {cards
                                .filter((n) => n !== card)
                                .map((n) => (
                                  <option key={n.id} value={n.id}>
                                    {title(n)}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <button onClick={() => branch(true)}>兄弟を追加</button>
                          {card.type === 'group' && (
                            <button onClick={tidy}>内部を整列して枠を調整</button>
                          )}
                        </details>
                      )}
                      {selection.length > 1 && <button onClick={tidy}>選択範囲を整列</button>}
                      {line?.grovescope?.type === 'contains' && (
                        <button
                          onClick={() => {
                            const result = insert(doc, line)
                            edit(() => result.doc)
                            locate(result.n)
                            focus()
                          }}
                        >
                          間にノードを挿入
                        </button>
                      )}
                    </>
                  }
                  update={(m) => update(card!, m)}
                  child={() => branch()}
                  relate={(type) =>
                    modify({
                      ...doc,
                      edges: edges.map((e) =>
                        e === line
                          ? { ...e, grovescope: { ...e.grovescope, type: type || undefined } }
                          : e,
                      ),
                    })
                  }
                  count={selection.length}
                  expand={() => {
                    setEditorOrigin(document.querySelector<HTMLTextAreaElement>('aside textarea#primary'))
                    setEditor('text')
                  }}
                  summary={wbg && card ? workSummary(model, card) : undefined}
                  impactPanel={
                    scope && (
                      <Impact
                        model={model}
                        scope={scope}
                        jump={jumpToNode}
                        only={only}
                        toggle={() => {
                          setOnly(!only)
                          fitVisible()
                        }}
                      />
                    )
                  }
                  copy={copyNodes}
                  card={card}
                  line={line}
                  patch={patch}
                  reorder={reorder}
                  del={del}
                  close={() => select()}
                />
              )}
            </div>
            {!graph && (
              <div className="workspace">
                {view === '文書' ? (
                  <Explorer doc={doc} editBody={(offset, child) => { setChildId(child); setEditorStart(offset ?? 0); setEditor('markdown') }} model={model} layers={layers} active={active}
                    name={name} card={card} results={resultIds} filtering={filtering}
                    query={query} filter={filter} restoreSearch={(q,f) => { setQuery(q); setFilter(f) }}
                    bookmarks={views.map(v => v.name)} bookmark={i => openBookmark(views[i])}
                    reveal={id => { setFilter(blank); setQuery(''); select([id]) }}
                    jump={(id, i) => {
                      if (i !== undefined && i !== active) { switchTo(i); setView('文書') }
                      else if (!resultIds.has(id)) { setFilter(blank); setQuery('') }
                      select(id ? [id] : [])
                    }}>
                    {id => <Views doc={doc} model={model} view={view} documentId={id}
                      resultIds={resultIds} filtering={filtering} open={jumpToNode}
                      update={update} modify={modify}
                      editBody={n => { select([n.id]); setEditor('markdown') }} />}
                  </Explorer>
                ) : <Views
                  doc={doc}
                  model={model}
                  view={view}
                  resultIds={resultIds}
                  filtering={filtering}
                  open={jumpToNode}
                  update={update}
                  modify={modify}
                  editBody={(n) => {
                    select([n.id])
                    setEditor('markdown')
                  }}
                />}
              </div>
            )}
            {(error || (dirty && backupFailed)) && (
              <div role="alert">
                {dirty && backupFailed && (
                  <div>復旧用コピーを更新できません。閉じる前にファイルに保存してください。</div>
                )}
                {error && (
                  <div className="row">
                    <span>{error}</span>
                    <button aria-label="エラーを閉じる" onClick={() => {
                      setError('')
                      board.current?.focus({ preventScroll: true })
                    }}>×</button>
                  </div>
                )}
              </div>
            )}
          </main>
        </Styles.Provider>
        {reading.length > 0 && <MarkdownReader
          depth={reading.length}
          path={reading[reading.length - 1]}
          back={reading.length > 1 ? () => setReading(stack => stack.slice(0, -1)) : undefined}
          close={() => setReading([])}
        />}
        {editor && (
          <Editor
            json={editor === 'json'}
            initial={
              editor === 'json'
                ? JSON.stringify(doc, null, 2)
                : editor === 'text'
                  ? String(card?.text ?? '')
                  : String(editedCard?.grovescope?.body ?? editedCard?.text ?? '')
            }
            origin={editorOrigin}
            start={editorStart}
            close={() => {
              setEditorOrigin(null)
              setChildId(undefined)
              setEditorStart('')
              setEditor(undefined)
              // Editing away a search match can unmount the dialog's opener.
              if (view === '文書' && editor === 'markdown' && filtering) {
                requestAnimationFrame(() => {
                  if (document.activeElement === document.body) searchBox.current?.focus()
                })
              }
            }}
            apply={(text) => {
              if (editor === 'text') return patch('text', text)
              if (editor === 'markdown') {
                if (!editedCard) throw new Error('編集対象が見つかりません')
                return editedCard.type === 'text' && editedCard.grovescope?.body === undefined
                  ? patch('text', text, editedCard)
                  : update(editedCard, { body: text })
              }
              const next = read(text)
              clearFilters()
              setFolds([])
              edit(() => next)
              select()
              setError('')
              if (next.nodes?.length)
                requestAnimationFrame(() => void flow.fitView({ padding: 0.18, maxZoom: 1 }))
            }}
          />
        )}
        <footer>
          {cards.length} ノード　{edges.length} 接続線
          <div aria-live="polite" className="save-receipt">{busy ? '読み込み中…' : receipt?.message}</div>
          <span hidden={busy || !!receipt}>
            {graph
              ? wbg
                ? 'WBG · 作業を選択して詳細と前提を確認'
                : '四辺の点をドラッグして接続　·　Shift + クリックで複数選択'
              : view === 'カンバン'
                ? 'カードを移動して状態を変更'
                : view === '文書' ? '「グラフで表示」でノードの位置へ'
                : '項目名を押すとグラフで表示'}
          </span>
        </footer>
      </div>
    </Files.Provider>
  )
}
createRoot(document.getElementById('root')!).render(
  <ReactFlowProvider>
    <App />
  </ReactFlowProvider>,
)
