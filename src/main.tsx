import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Background,
  ConnectionMode,
  Controls,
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
import { ClipboardPaste, Braces } from 'lucide-react'
import { demo } from './demo'
import './style.css'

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
  const [clipboard, setClipboard] = useState<Document>({})
  const [editor, setEditor] = useState<'json' | 'markdown'>()
  const offset = useRef(0)
  const dirty = doc !== saved
  const cards = doc.nodes ?? [],
    edges = doc.edges ?? []
  const byId = new Map(cards.map((n) => [n.id, n]))
  const card = selection.length === 1 && !lines.length ? byId.get(selection[0]) : undefined
  const line =
    lines.length === 1 && !selection.length ? edges.find((e) => e.id === lines[0]) : undefined

  function select(nodes: string[] = [], edges: string[] = []) {
    setSelection(nodes)
    setLines(edges)
  }
  function replace(next: Document, filename: string) {
    if (history.latest.current !== saved && !confirm('未保存の変更を破棄しますか？')) return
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
  }
  async function open(f?: File) {
    if (!f || busy) return
    setBusy(true)
    try {
      replace(read(await f.text()), f.name)
    } catch (err) {
      setError('開けませんでした。' + String(err))
    } finally {
      setBusy(false)
    }
  }
  function save() {
    history.finish()
    try {
      const source = write(doc)
      read(source)
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([source], { type: 'application/json' }))
      link.download = name.endsWith('.canvas') ? name : name + '.canvas'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      setError('')
      setSaved(doc)
    } catch (err) {
      setError('保存できません。' + String(err))
    }
  }
  function focus() {
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('aside textarea, aside input')?.focus(),
    )
  }
  function add(type: Card['type'], point?: { x: number; y: number }) {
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
      ...{ text: { text: '' }, file: { file: '' }, link: { url: '' }, group: { label: '' } }[type],
    } as Card
    while (cards.some((c) => c.x === n.x && c.y === n.y)) {
      n.x += 28
      n.y += 28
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
    offset.current += 26
    const copy = duplicate(clipboard, new Set(clipboard.nodes.map((n) => n.id)), offset.current)
    edit((d) => ({ ...d, nodes: [...cards, ...copy.nodes], edges: [...edges, ...copy.edges] }))
    select(copy.nodes.map((n) => n.id))
  }
  function del() {
    if (!selection.length && !lines.length) return
    edit((d) => remove(d, new Set(selection), new Set(lines)))
    select()
  }
  function patch(key: string, value: string | undefined) {
    const target = card ?? line!
    edit(
      (d) =>
        card
          ? { ...d, nodes: d.nodes?.map((n) => (n.id === card.id ? { ...n, [key]: value } : n)) }
          : { ...d, edges: d.edges?.map((e) => (e.id === target.id ? { ...e, [key]: value } : e)) },
      target.id + ':' + key,
    )
  }
  function reorder(front: boolean) {
    const rest = cards.filter((n) => n !== card)
    edit((d) => ({ ...d, nodes: front ? [...rest, card!] : [card!, ...rest] }))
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
        if (n.type === 'group' && c.dragging) {
          for (const child of enclosed(n, cards)) {
            if (moved.has(child.id)) continue
            moved.add(child.id)
            next.set(child.id, { ...child, x: child.x + x - n.x, y: child.y + y - n.y })
          }
        }
        next.set(n.id, { ...n, x, y })
      }
    }
    if (cards.some((n) => next.get(n.id) !== n))
      edit((d) => ({ ...d, nodes: [...next.values()] }), 'drag')
  }
  function step(redo = false) {
    history.step(redo)
    select()
  }
  useEffect(() => {
    document.title = (dirty ? '● ' : '') + name + ' — Grovescope'
    function before(e: BeforeUnloadEvent) {
      if (dirty) e.preventDefault()
    }
    function keys(e: KeyboardEvent) {
      if (editor || e.isComposing) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 's') {
        e.preventDefault()
        save()
        return
      }
      if (e.target instanceof HTMLElement && e.target.closest('input,textarea,select')) return
      if (k === 'escape') select()
      if (['delete', 'backspace'].includes(k)) {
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
        select(cards.map((n) => n.id))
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
    window.addEventListener('keydown', keys)
    window.addEventListener('beforeunload', before)
    window.addEventListener('pointerup', history.finish)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('beforeunload', before)
      window.removeEventListener('pointerup', history.finish)
    }
  })
  return (
    <div
      className="shell"
      onBlur={history.finish}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (!editor) void open(e.dataTransfer.files[0])
      }}
    >
      <header>
        <div className="brand">
          <Trees />
          <span>Grovescope</span>
        </div>
        <input
          className="filename"
          aria-label="ファイル名"
          value={name}
          onChange={(ev) => setName(ev.target.value)}
        />
        <span className="dot">{dirty ? '●' : ''}</span>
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
        <button title="新規" onClick={() => replace(empty, 'Untitled.canvas')}>
          <FilePlus />
        </button>
        <button title="開く" onClick={() => file.current?.click()}>
          <FolderOpen />
          <span>開く</span>
        </button>
        <button title="Raw JSON" onClick={() => setEditor('json')}>
          <Braces />
          <span>Raw JSON</span>
        </button>
        <button title="保存" className="save" onClick={save}>
          <Download />
          <span>保存</span>
        </button>
      </header>
      <main ref={board} inert={busy}>
        <ReactFlow<FlowCard>
          nodeTypes={nodeTypes}
          nodes={cards.map((n, i) => cardView(n, i, selection.includes(n.id)))}
          edges={edges.map((e) => lineView(e, byId, lines.includes(e.id)))}
          connectionMode={ConnectionMode.Loose}
          deleteKeyCode={null}
          minZoom={0.1}
          elevateNodesOnSelect={false}
          onNodesChange={move}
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
          onNodeDoubleClick={focus}
          onPaneClick={() => select()}
          onConnect={(c) =>
            edit((d) => ({ ...d, edges: [...edges, { id: id(), ...endpoints(c) }] }))
          }
          onReconnect={(old, c) =>
            edit((d) => ({
              ...d,
              edges: edges.map((e) => (e.id === old.id ? { ...e, ...endpoints(c) } : e)),
            }))
          }
          zoomOnDoubleClick={false}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).classList.contains('react-flow__pane'))
              add('text', flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
          }}
        >
          <Background gap={20} size={1.1} color="#c1cdc6" />
          <Controls showInteractive={false} />
        </ReactFlow>
        <nav>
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
          <button title="元に戻す" disabled={!history.canUndo} onClick={() => step()}>
            <Undo2 />
          </button>
          <button title="やり直す" disabled={!history.canRedo} onClick={() => step(true)}>
            <Redo2 />
          </button>
        </nav>
        {!cards.length && (
          <section>
            <Trees size={42} />
            <h1>最初のメモを置く</h1>
            <p>余白をダブルクリックして自由に書き始められます。</p>
            <button className="save" onClick={() => add('text')}>
              テキストを追加
            </button>
            <button onClick={() => replace(demo, 'Demo.canvas')}>サンプルを開く</button>
          </section>
        )}
        {(selection.length > 0 || line) && (
          <Inspector
            count={selection.length}
            expand={() => setEditor('markdown')}
            copy={copyNodes}
            card={card}
            line={line}
            patch={patch}
            reorder={reorder}
            del={del}
            close={() => select()}
          />
        )}
        {error && (
          <button role="alert" onClick={() => setError('')}>
            {error} ×
          </button>
        )}
      </main>
      {editor && (
        <Editor
          json={editor === 'json'}
          initial={editor === 'json' ? JSON.stringify(doc, null, 2) : String(card?.text ?? '')}
          close={() => setEditor(undefined)}
          apply={(text) => {
            if (editor === 'markdown') return patch('text', text)
            const next = read(text)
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
        <span>四辺の点をドラッグして接続　·　Shift + クリックで複数選択</span>
        <button onClick={() => replace(demo, 'Demo.canvas')}>サンプル</button>
      </footer>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <ReactFlowProvider>
    <App />
  </ReactFlowProvider>,
)
