import { useContext, useEffect, useRef, useMemo, useState, type ReactNode } from 'react'
import { Files, assetKey } from './Assets'
import type { Card, Document } from './canvas/document'
import { matches, blank, type Filter } from './filter'
import { analyze, kind, relations, title, type Model } from './work'
import { resolveLink } from './workspace'
import { decodeBackup, prefix } from './storage'

type Layer = { name: string; doc: Document }
type Ref = { shortcut?: boolean; label: string; id: string; layer?: number; missing?: boolean }

function indexLinks(doc: Document, layers: Layer[], active: number, name: string) {
  const outgoing = new Map<string, Ref[]>()
  const incoming = new Map<string, Ref[]>()
  function add(map: Map<string, Ref[]>, id: string, ref: Ref) {
    if (!map.has(id)) map.set(id, [])
    map.get(id)!.push(ref)
  }
  for (const edge of doc.edges ?? []) {
    const type = kind(edge)
    const label = [type && relations[type], edge.label].filter(Boolean).join('・') || '接続'
    add(outgoing, edge.fromNode, { label, id: edge.toNode, shortcut:type === 'references' })
    add(incoming, edge.toNode, { label, id: edge.fromNode })
  }
  const files = layers.map((l,i) => i === active ? { name, doc } : l)
  if (!files.length) files.push({ name, doc })
  const paths = new Map(files.map((l,i) => [l.name,i]))
  const ids = files.map(l => new Map(l.doc.nodes?.map(n => [n.id,n])))
  files.forEach((l,i) => {
    for (const n of l.doc.nodes ?? []) {
      for (const link of n.grovescope?.links ?? []) {
        const path = resolveLink(l.name, link.file)
        const layer = paths.get(path)
        if (l.doc === doc) add(outgoing,n.id,{
          shortcut:true, label: path, id: link.node, layer, missing: layer === undefined || !ids[layer].has(link.node),
        })
        if (path === name) add(incoming,link.node,{ label: l.name, id: n.id, layer: i })
      }
    }
  })
  return { incoming, outgoing, ids }
}

function Versions({ name, card }: { name: string; card: Card }) {
  const [items] = useState(() => {
    const rows: string[] = []
    try {
      for (const key of Object.keys(localStorage).filter(k => k.startsWith(prefix)).sort().reverse()) {
        try {
          const saved = decodeBackup(localStorage.getItem(key)!)
          if (saved.name !== name) continue
          const old = saved.doc.nodes?.find(n => n.id === card.id)
          if (old) rows.push(new Date(Number(key.slice(prefix.length).split('-')[0])).toLocaleString() + ' · ' + title(old))
        } catch { rows.push('読み込めない保存履歴があります') }
      }
    } catch { rows.push('履歴を取得できません') }
    return rows
  })
  return <>{items.length ? items.map((v,i) => <p key={i}>{v}</p>) : '同名 Canvas・同一 ID の保存なし'}</>
}

function folders(paths: string[], render: (path: string) => ReactNode, base = ''): ReactNode {
  const groups = new Map<string,string[]>()
  const leaves = []
  for (const path of paths) {
    const end = path.indexOf('/',base.length)
    if (end < 0) leaves.push(render(path))
    else {
      const folder = path.slice(0,end+1)
      if (!groups.has(folder)) groups.set(folder,[])
      groups.get(folder)!.push(path)
    }
  }
  return <>{Array.from(groups,([folder,list]) => <details key={folder}>
    <summary>{folder.slice(base.length)}</summary>{folders(list,render,folder)}
  </details>)}{leaves}</>
}

// Keep only the last reading position for a live document, outside Canvas data.
const readingPositions = new WeakMap<Document, { id: string; top: number }>()

export function Explorer({ doc, model, layers, active, name, card, results, filtering, query, filter, restoreSearch,
  bookmarks, bookmark, jump, reveal, editBody, children }: {
  doc: Document; model: Model; layers: Layer[]; active: number; name: string; card?: Card
  query: string; filter: Filter; restoreSearch: (q:string, f:Filter) => void
  results: Set<string>; filtering: boolean; bookmarks: string[]; bookmark: (index: number) => void
  editBody: (offset?: number, child?: string) => void
  reveal: (id:string) => void; jump: (id: string, layer?: number) => void; children: (id?: string) => ReactNode
}) {
  const files = useContext(Files)
  const [mode, setMode] = useState('階層')
  const [all, readAll] = useState(false)
  const [info, show] = useState(() => !window.matchMedia('(max-width:850px)').matches)
  const details = useRef<HTMLElement>(null)
  const detailToggle = useRef<HTMLButtonElement>(null)
  function toggleDetails() {
    show(!info)
    if (!info && window.matchMedia('(max-width:850px)').matches)
      requestAnimationFrame(() => details.current?.focus())
  }
  const [history, expand] = useState(false)
  const [category, classify] = useState('')
  const [navigation, toggleNavigation] = useState(true)
  const [tag, tagBy] = useState('')
  const [limit, more] = useState(80)

  const nav = useRef<HTMLElement>(null)
  const focusRow = useRef<string | null>(null)
  useEffect(() => {
    const id = focusRow.current
    if (id === null) return
    focusRow.current = null
    Array.from(nav.current?.querySelectorAll<HTMLButtonElement>('[data-row-id]') ?? [])
      .find(button => button.dataset.rowId === id)?.focus()
  })
  const pendingFocus = useRef(false)
  useEffect(() => {
    if (!pendingFocus.current) return
    pendingFocus.current = false
    nav.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus()
  })
  const [hidden, fold] = useState<string[]>([])
  const { incoming, outgoing, ids } = useMemo(() => indexLinks(doc,layers,active,name),[doc,layers,active,name])
  const visible = model.rows.filter(({n}) => results.has(n.id))
  const current = card && results.has(card.id) ? card : visible[0]?.n
  const [anchor, center] = useState(() =>
    card && !filtering && visible.findIndex(row => row.n.id === card.id) >= 80 ? card.id : undefined)
  const [expanded, setExpanded] = useState<{ file: string; id: string; count: number }>()
  const childLimit = expanded && expanded.file === name && expanded.id === current?.id ? expanded.count : 80
  type Place = { tiles:boolean; origin?:string; id: string; file: string; top: number; continuous: boolean
    query: string; filter: Filter; mode: string; tag: string; category: string
    childLimit: number; limit: number; anchor?: string; hidden: string[]; navTop: number }
  const [preview, setPreview] = useState(false)
  const [back, setBack] = useState<Place[]>([])
  const [forward, setForward] = useState<Place[]>([])
  const reading = useRef<HTMLDivElement>(null)
  function editReadingPosition(n: Card) {
    const pane = reading.current!
    const tools = pane.querySelector('.reading-tools')!
    const top = tools.getBoundingClientRect().bottom
    const bottom = pane.getBoundingClientRect().bottom
    let offset = 0
    if (pane.scrollTop > 0) {
      // Markdown offsets are relative to the displayed body, which can omit its heading.
      for (const p of pane.querySelectorAll<HTMLElement>('.reader p[data-source-start]')) {
        const rect = p.getBoundingClientRect()
        if (rect.top >= bottom) break
        if (rect.bottom <= top) continue
        offset = Number(p.closest('article')?.dataset.sourceBase ?? 0) + Number(p.dataset.sourceStart)
        break
      }
    }
    visit(n.id)
    editBody(offset)
  }
  const [initialPosition] = useState(() => readingPositions.get(doc))
  const entering = useRef(true)
  const restore = useRef<Place | null>(null)
  const destination = useRef<string | null>(null)
  useEffect(() => {
    const place = restore.current
    const resume = entering.current && initialPosition?.id === current?.id ? initialPosition : undefined
    if (reading.current) reading.current.scrollTop =
      place && place.file === name && place.id === current?.id ? place.top : resume?.top ?? 0
    if (entering.current && card)
      nav.current?.querySelector('[data-row-id][aria-current="true"]')?.scrollIntoView({block:'nearest'})
    entering.current = false
    if (place && nav.current) nav.current.scrollTop = place.navTop
    if (place?.origin && place.file === name && place.id === current?.id) {
      const buttons = reading.current?.querySelectorAll<HTMLButtonElement>('.node-contents [data-origin]')
      Array.from(buttons ?? []).find(b => b.dataset.origin === place.origin)?.focus({preventScroll:true})
    }
    restore.current = null
    if (destination.current === current?.id && !all)
      reading.current?.querySelector<HTMLElement>('.reader .doc-head h3')?.focus()
    destination.current = null
  }, [current?.id, all, name])
  const tagCounts = new Map<string,number>()
  const labels = new Map<string,number>()
  for (const {n} of visible) {
    const label = title(n)
    labels.set(label,(labels.get(label) ?? 0) + 1)
    for (const t of new Set(n.grovescope?.tags)) tagCounts.set(t,(tagCounts.get(t) ?? 0) + 1)
  }
  const tags = [...tagCounts.keys()].sort((a,b) => a.localeCompare(b,'ja',{numeric:true}))
  const selected = tags.includes(tag) ? tag : ''
  function links(refs: Ref[] = [], contents = false) {
    return refs.length ? refs.map(({label,id,layer,missing},i) => {
      const origin = contents ? JSON.stringify([layer,id,i]) : undefined
      const target = layer === undefined ? model.byId.get(id) : ids[layer]?.get(id)
      return missing || !target ? <small key={i}>未解決 · {label} / {id}
        （{missing && layer === undefined ? 'Canvas 未読込' : '対象 ID なし'}）</small> :
        <button key={i} data-origin={origin} onClick={() => go(id,layer,false,origin)}>{label} · {title(target)}
          {preview && <small style={{display:'block',overflowWrap:'anywhere'}}>
            {id} · {(target.grovescope?.body || (target.type === 'text' ? target.text : target.type === 'file' ? target.file : target.type === 'link' ? target.url : title(target))).slice(0,200)}
          </small>}
        </button>
    }) : <small>なし</small>
  }
  function visit(id: string, layer?: number) {
    if (layer !== undefined && layer !== active) {
      center(undefined)
      fold([])
      tagBy('')
      more(80)
    }
    readAll(false)
    jump(id,layer)
  }
  function append(stack: Place[], origin?:string) {
    return current ? [...stack.slice(-99), {tiles, origin, id:current.id, file:name, top:reading.current?.scrollTop ?? 0, continuous:all,
      query, filter, mode, tag, category, childLimit, limit, anchor, hidden, navTop:nav.current?.scrollTop ?? 0}] : stack
  }
  function go(id: string, layer?: number, keepRowFocus = false, origin?:string) {
    if (current?.id !== id || (layer !== undefined && layer !== active)) {
      if (!keepRowFocus) destination.current = id
      setBack(append(back,origin))
      setForward([])
    }
    visit(id,layer)
  }
  const backButton = useRef<HTMLButtonElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  function travel(previous: boolean) {
    const stack = [...(previous ? back : forward)]
    while (stack.length) {
      const spot = stack.pop()!
      const layer = spot.file === name ? active : layers.findIndex(l => l.name === spot.file)
      if (layer < 0 || !(layer === active ? model.byId : ids[layer])?.has(spot.id)) continue
      if (previous) setForward(append(forward))
      else setBack(append(back))
      restore.current = spot
      visit(spot.id,layer)
      const targetModel = layer === active ? model : analyze(layers[layer].doc)
      const target = targetModel.byId.get(spot.id)!
      if (matches(target,spot.query,spot.filter,targetModel)) restoreSearch(spot.query,spot.filter)
      else restoreSearch('',blank)
      setTiles(spot.tiles)
      setMode(spot.mode)
      tagBy(spot.tag)
      classify(spot.category)
      more(spot.limit)
      setExpanded({ file: spot.file, id: spot.id, count: spot.childLimit })
      center(spot.anchor)
      fold(spot.hidden)
      readAll(spot.continuous)
      break
    }
    const source = previous ? backButton : nextButton
    const target = previous ? nextButton : backButton
    if (!stack.length && document.activeElement === source.current) {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body || document.activeElement === source.current) {
          if (target.current && !target.current.disabled) target.current.focus({preventScroll:true})
          else detailToggle.current?.focus({preventScroll:true})
        }
      })
    }
    if (previous) setBack(stack)
    else setForward(stack)
  }
  function issue(n: Card) {
    const out = outgoing.get(n.id)
    return [
      !incoming.has(n.id) && !out && '孤立',
      out?.some(r => r.missing) && '未解決',
      n.type === 'file' && !files.assets.has(assetKey(files.base ?? '', n.file)) && 'ファイル未確認',
      n.grovescope?.tags?.includes('要再検討') && '要再検討',
    ].filter((item): item is string => typeof item === 'string')
  }
  const issues = new Map(mode === '点検' ? visible.map(({n}) => [n.id,issue(n)] as const) : [])
  const collapsed = new Set(hidden)
  let skip = Infinity
  const tree = mode === '階層' && !filtering
  const rows = visible.filter(({n,depth}) => {
    if (mode === 'タグ' && selected) return n.grovescope?.tags?.includes(selected)
    if (mode === '着手可能') return model.ready(n)
    if (mode === '点検') return category ? issues.get(n.id)?.includes(category) : !!issues.get(n.id)?.length
    if (tree) {
      if (depth > skip) return false
      skip = collapsed.has(n.id) ? depth : Infinity
    }
    return true
  })
  const index = tree && anchor ? rows.findIndex(({n}) => n.id === anchor) : -1
  const offset = Math.max(0, index - 20)
  function moveFocus(key:string, index:number) {
    const {n,depth} = rows[index]
    const branch = !!model.children.get(n.id)?.length
    if (key === 'ArrowRight' && branch && collapsed.has(n.id)) {
      fold(hidden.filter(id => id !== n.id))
      return
    }
    if (key === 'ArrowLeft' && branch && !collapsed.has(n.id)) {
      fold([...hidden,n.id])
      return
    }
    let destination = index
    if (key === 'Home') destination = 0
    if (key === 'End') destination = rows.length - 1
    if (key === 'ArrowDown') destination++
    if (key === 'ArrowUp') destination--
    if (key === 'ArrowRight' && rows[index+1]?.depth > depth) destination++
    if (key === 'ArrowLeft') {
      const parent = model.parent.get(n.id)
      if (parent !== undefined) destination = rows.findIndex(row => row.n.id === parent)
    }
    const target = rows[destination]?.n
    if (!target || target === n) return
    if (destination < offset || destination >= offset+limit) {
      focusRow.current = target.id
      if (tree) center(target.id)
      else more(limit+80)
    } else {
      nav.current?.querySelectorAll<HTMLButtonElement>('[data-row-id]')[destination-offset]?.focus()
    }
  }
  function revealCurrent(n: Card) {
    const parents = new Set<string>()
    let parent = model.parent.get(n.id)
    while (parent !== undefined) {
      parents.add(parent)
      parent = model.parent.get(parent)
    }
    fold(hidden.filter(id => !parents.has(id)))
    toggleNavigation(true)
    pendingFocus.current = true
    center(n.id)
    setMode('階層')
    more(80)
    reveal(n.id)
  }
  const path: Card[] = []
  let at = current && model.parent.get(current.id)
  while (at !== undefined && path.length < 3) {
    const node = model.byId.get(at)
    if (!node) break
    path.unshift(node)
    at = model.parent.get(at)
  }
  const direct = current ? model.children.get(current.id) ?? [] : []
  const shortcuts = current ? outgoing.get(current.id)?.filter(ref => ref.shortcut) ?? [] : []
  const [tiles, setTiles] = useState(false)
  const refs = current && <>
    {!!(incoming.get(current.id)?.length || outgoing.get(current.id)?.length) &&
      <button aria-pressed={preview} onClick={() => setPreview(!preview)}>接続先と接続元の抜粋</button>}
    <h4>参照先・接続先</h4>{links(outgoing.get(current.id))}
    <h4>参照元・接続元</h4>{links(incoming.get(current.id))}
  </>
  const paths = new Map(layers.map((l,i) => [l.name,i]))
  const sources = [...new Set([name,...paths.keys(),...files.assets.keys()])].sort()
  const similar = current && visible.filter(({n}) => n.id !== current.id &&
    n.grovescope?.tags?.some(t => current.grovescope?.tags?.includes(t)))
  return <div className="explorer">
    <section ref={nav} hidden={!navigation} id="explorer-nav" aria-label="探索">
      <select aria-label="探し方" value={mode} onChange={e => { setMode(e.target.value); center(undefined); more(80); classify('') }}>
        {['階層','タグ','ファイル','参照','ブックマーク','着手可能','点検'].map(m => <option key={m}>{m}</option>)}
      </select>
      {mode === 'ファイル' ? folders(sources,path => {
        const i = paths.get(path)
        const label = path.split('/').pop()
        if (path === name) return <strong key={path}>{label}</strong>
        if (i !== undefined) return <button key={path} onClick={() => go(layers[i].doc.nodes?.[0]?.id ?? '',i)}>{label}</button>
        return /\.md$/i.test(path) ? <button key={path} onClick={() => files.view?.(path)}>{label}</button> : <small key={path}>{label}</small>
      }) : mode === 'ブックマーク' ? bookmarks.length ? bookmarks.map((b,i) =>
        <button key={i} onClick={() => { readAll(false); bookmark(i) }}>{b}</button>) : '登録なし'
      : mode === '参照' ? refs ?? '選択なし' : <>
        {mode === 'タグ' && <select aria-label="タグで探す" value={selected} onChange={e => { tagBy(e.target.value); more(80) }}>
          <option value="">すべて</option>{tags.map(t => <option value={t} key={t}>{t}（{tagCounts.get(t)}）</option>)}
        </select>}
        {mode === '点検' && <select aria-label="点検項目" value={category}
          onChange={e => { classify(e.target.value); more(80) }}>
          <option value="">すべての指摘</option>
          {['孤立','未解決','ファイル未確認','要再検討'].map(item =>
            <option key={item} value={item}>{item}（{[...issues.values()].filter(values => values.includes(item)).length}）</option>)}
        </select>}
        {tree && model.parent.size > 0 && <button onClick={() => {
          fold(hidden.length ? [] : [...new Set(model.parent.values())])
          center(undefined)
        }}>{hidden.length ? 'すべて展開' : 'すべて折りたたむ'}</button>}
        <small role="status">{rows.length ? (filtering ? '検索結果 ' : '') + rows.length + ' 件' :
          mode === '点検' ? '該当する指摘はありません' :
          mode === '着手可能' ? '前提を満たした未着手の作業はありません' : '該当する項目はありません'}</small>
        {offset > 0 && <button onClick={() => center(rows[Math.max(0,offset-60)].n.id)}>前の項目</button>}
        {rows.slice(offset,offset+limit).map(({n,depth},i) => <div key={n.id} style={{paddingInlineStart: tree ? Math.min(depth,6)*12 : 0}}>
          {tree && !!model.children.get(n.id)?.length &&
            <button aria-label={title(n)+' の子'} aria-expanded={!collapsed.has(n.id)}
              onClick={() => fold(collapsed.has(n.id) ? hidden.filter(id => id !== n.id) : [...hidden,n.id])}>
              {collapsed.has(n.id) ? '▸' : '▾'}
            </button>}
          <button data-row-id={n.id} aria-keyshortcuts="F2" title="Enter で開く、F2 で本文を編集" onKeyDown={event => {
            if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
            if (event.key === 'F2') {
              event.preventDefault()
              go(n.id,active,true)
              editBody()
              return
            }
            if (!['ArrowUp','ArrowDown'].includes(event.key) &&
                !(tree && ['ArrowLeft','ArrowRight','Home','End'].includes(event.key))) return
            event.preventDefault()
            moveFocus(event.key,offset+i)
          }} aria-current={current === n} onClick={() => go(n.id,active,true)}>
            {mode === '点検' && <small>{issues.get(n.id)?.join('・')}</small>}{title(n)}
            {(labels.get(title(n)) ?? 0) > 1 && <small>{n.id}</small>}
          </button>
        </div>)}
        {rows.length > offset+limit && <button onClick={() => more(limit+80)}>さらに表示</button>}
      </>}
    </section>
    <div ref={reading} onScroll={event => {
      if (current && !all) readingPositions.set(doc, {id:current.id, top:event.currentTarget.scrollTop})
    }}>
      <div className="reading-tools">
      <button aria-expanded={navigation} aria-controls="explorer-nav" onClick={() => { toggleNavigation(!navigation); if (!navigation) requestAnimationFrame(() => nav.current?.querySelector('select')?.focus()) }}>探索</button>
      <button ref={backButton} disabled={!back.length} onClick={() => travel(true)}>戻る</button>
      <button ref={nextButton} disabled={!forward.length} onClick={() => travel(false)}>進む</button>
      {current && (!tree || !rows.slice(offset,offset+limit).some(row => row.n.id === current.id)) &&
        <button onClick={() => revealCurrent(current)}>{filtering ? '絞り込みを解除して階層で表示' : '階層で表示'}</button>}
      {!all && current && <button onClick={() => editReadingPosition(current)}>編集</button>}
      <button aria-pressed={all} onClick={() => readAll(!all)}>連続表示</button>
      {current && <button ref={detailToggle} aria-expanded={info} onClick={toggleDetails}>詳細</button>}
      </div>
      {!all && !!path.length && <div className="ancestors" role="navigation" aria-label="親階層">
        {at !== undefined && '… / '}
        {path.map(n => <button key={n.id} onClick={() => go(n.id)}>{title(n)}</button>)}
      </div>}
      <div key={all ? 'all' : current?.id}>{children(all ? undefined : current?.id)}</div>
      {!all && !filtering && current && (direct.length > 0 || shortcuts.length > 0) &&
        <Contents edit={id => editBody(undefined,id)} nodes={direct} tiles={tiles} limit={childLimit}
          more={count => setExpanded({ file: name, id: current.id, count })}
          change={setTiles} go={id => go(id,active,false,`child:${id}`)} shortcuts={shortcuts.length ? links(shortcuts,true) : null} />}
    </div>
    {info && current && <section ref={details} tabIndex={-1} aria-label="ノード詳細">
      <button className="back-to-body" onClick={() => detailToggle.current?.focus()}>本文に戻る</button>
      <b>{title(current)}</b><small>{name} · {current.id} · {current.type}</small>
      {current.grovescope?.tags?.map(t => <button key={t} onClick={() => { toggleNavigation(true); setMode('タグ'); tagBy(t); more(80) }}>#{t}</button>)}
      {model.ready(current) && <details>
        <summary>引き継ぎメモ</summary>
        <small>内容と共有先を確認してからコピーしてください。</small>
        <textarea readOnly rows={10} style={{width:'100%', boxSizing:'border-box'}}
          aria-label="引き継ぎ内容" onFocus={e => e.currentTarget.select()}
          value={[
            '# ' + title(current), name + ' / ' + current.id,
            current.grovescope?.body ?? (current.type === 'text' ? current.text : current.type === 'file' ? current.file : current.type === 'link' ? current.url : ''),
            ...(outgoing.get(current.id) ?? []).map(ref => {
              const target = ref.layer === undefined ? model.byId.get(ref.id) : ids[ref.layer]?.get(ref.id)
              return '- ' + ref.label + ' / ' + ref.id + ' · ' + (ref.missing || !target ? '未解決' : title(target))
            }),
          ].join('\n')} />
      </details>}
      {mode !== '参照' && refs}
      <h4>共通タグ</h4>
      {similar?.slice(0,12).map(({n}) => <button key={n.id} onClick={() => go(n.id)}>{title(n)}</button>)}
      {!similar?.length && <small>なし</small>}
      <button aria-expanded={history} onClick={() => expand(!history)}>ローカル保存履歴</button>
      {history && <Versions key={JSON.stringify([name, current.id])} name={name} card={current} />}
    </section>}
  </div>
}

function Contents({nodes,tiles,change,go,edit,shortcuts,limit,more}: {
  limit:number; more:(count:number)=>void
  edit:(id:string)=>void
  nodes:Card[]; tiles:boolean; change:(value:boolean)=>void; go:(id:string)=>void; shortcuts:ReactNode
}) {
  const counts = new Map<string,number>()
  for (const node of nodes) counts.set(title(node),(counts.get(title(node)) ?? 0)+1)
  return <div role="navigation" className="node-contents" aria-label="直下の項目">
    {nodes.length > 0 && <>
      <label>子ノード ({nodes.length})
        <select aria-label="子ノードの表示" value={tiles?'タイル':'一覧'} onChange={e => change(e.target.value==='タイル')}>
          <option>一覧</option><option>タイル</option>
        </select>
      </label>
      <ul className={tiles?'node-tiles':''}>
        {nodes.slice(0,limit).map(node => {
          const label = title(node)
          const body = node.grovescope?.body || (node.type==='text' ? node.text : node.type==='file' ? node.file : node.type==='link' ? node.url : '')
          return <li key={node.id}><button data-origin={`child:${node.id}`} aria-keyshortcuts="F2" title="Enter で開く、F2 で本文を編集" onClick={() => go(node.id)} onKeyDown={event => {
            if (event.key !== 'F2' || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
            event.preventDefault()
            edit(node.id)
          }}>
            <strong>{label}</strong>
            {counts.get(label)! > 1 && <small>{node.id}</small>}
            {tiles && body && body !== label && <span>{body.slice(0,160)}</span>}
            {tiles && !!node.grovescope?.tags?.length && <small>{node.grovescope.tags.join(' · ')}</small>}
          </button></li>
        })}
      </ul>
      {nodes.length>limit && <button onClick={() => more(limit+80)}>子をさらに表示</button>}
    </>}
    {shortcuts && <div><strong>↗ ショートカット</strong>{shortcuts}</div>}
  </div>
}
