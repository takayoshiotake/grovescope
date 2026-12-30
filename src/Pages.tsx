import { useRef, useState } from 'react'
import { useReactFlow, useViewport } from '@xyflow/react'
import { Printer } from 'lucide-react'
import { frame, pageSchema, type Sheet } from './pages'
import { title, kind, relations } from './work'
import type { Document, Card } from './canvas/document'
const sizes: Record<string, number[]> = {
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  B4: [257, 364],
  B5: [182, 257],
  Letter: [215.9, 279.4],
  '16:9': [1920, 1080],
  '4:3': [1440, 1080],
}
const mm = 96 / 25.4
export function Sheets({ pages }: { pages: Sheet[] }) {
  const v = useViewport()
  return (
    <div className="sheet-layer">
      {pages
        .filter((p) => !p.hidden)
        .map((p, i) => {
          const b = frame(p)
          return (
            <div
              key={i}
              className="sheet"
              style={{
                left: v.x + b.x * v.zoom,
                top: v.y + b.y * v.zoom,
                width: b.width * v.zoom,
                height: b.height * v.zoom,
              }}
            >
              <b>{p.name}</b>
              <i style={{ inset: b.m * v.zoom }} />
            </div>
          )
        })}
    </div>
  )
}
function drawing(doc: Document, p: Sheet) {
  const { x, y, width, height, m } = frame(p)
  const xml = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const nodes = doc.nodes ?? [],
    index = new Map(nodes.map((n) => [n.id, n]))
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${p.w}" height="${p.h}" viewBox="${x} ${y} ${width} ${height}"><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="white"/><clipPath id="area"><rect x="${x + m}" y="${y + m}" width="${width - 2 * m}" height="${height - 2 * m}"/></clipPath><g clip-path="url(#area)" font-family="sans-serif" fill="#183c34">`
  for (const e of doc.edges ?? []) {
    const a = index.get(e.fromNode)!,
      b = index.get(e.toNode)!,
      ax = a.x + a.width / 2,
      ay = a.y + a.height / 2,
      bx = b.x + b.width / 2,
      by = b.y + b.height / 2
    out += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#64847e" stroke-width="2"/><text x="${(ax + bx) / 2}" y="${(ay + by) / 2 - 5}" text-anchor="middle" font-size="12">${xml(e.label || relations[kind(e)!] || '')}</text>`
  }
  for (const n of nodes) {
    out += `<svg x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}"><rect width="100%" height="100%" rx="6" stroke="#24765c" stroke-width="3" fill="${n.type === 'group' ? 'none' : '#f3faf7'}"/><text x="10" y="24" font-weight="bold">${xml(title(n))}</text>`
    const body = n.type === 'text' ? n.text.split('\n').slice(1).join(' ').trim() : ''
    const count = Math.max(1, Math.floor((n.width - 20) / 14))
    for (let i = 0; i * count < body.length && 50 + i * 19 < n.height; i++)
      out += `<text x="10" y="${50 + i * 19}" font-size="14">${xml(body.slice(i * count, (i + 1) * count))}</text>`
    out += '</svg>'
  }
  return out + '</g></svg>'
}
async function output(doc: Document, p: Sheet, type: string) {
  const svg = drawing(doc, p),
    blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  if (type === 'PDF') {
    const win = window.open('', '_blank')
    if (!win) throw Error('印刷用のウィンドウを許可してください')
    const style = win.document.createElement('style')
    style.textContent = `@page{size:${p.w / mm}mm ${p.h / mm}mm;margin:0} body{margin:0}svg{display:block;width:100%;height:auto}`
    win.document.head.append(style)
    win.document.body.append(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement)
    win.print()
    return
  }
  const url = URL.createObjectURL(blob),
    link = document.createElement('a')
  try {
    link.download = p.name + '.' + type.toLowerCase()
    link.href = url
    if (type === 'PNG') {
      if (p.w * p.h > 32000000) throw Error('PNG は3200万画素以内にしてください')
      const img = new Image()
      img.src = url
      await img.decode()
      const c = document.createElement('canvas')
      c.width = Math.round(p.w)
      c.height = Math.round(p.h)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      link.href = c.toDataURL()
    }
    link.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
}
export function Pages({
  doc,
  selected,
  apply,
}: {
  doc: Document
  selected: Card[]
  apply: (d: Document) => void
}) {
  const pages = doc.grovescope?.pages ?? [],
    ref = useRef<HTMLDialogElement>(null),
    flow = useReactFlow()
  const [draft, set] = useState<Sheet>(),
    [at, index] = useState(0),
    [unit, units] = useState(1)
  function save(next: Sheet[]) {
    apply({ ...doc, grovescope: { ...doc.grovescope, pages: next } })
    set(undefined)
  }
  function add(fit: boolean) {
    const rect = document.querySelector('.react-flow')!.getBoundingClientRect(),
      pos = flow.screenToFlowPosition({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })
    const x = fit ? Math.min(...selected.map((n) => n.x)) - 20 : Math.round(pos.x - 397),
      y = fit ? Math.min(...selected.map((n) => n.y)) - 20 : Math.round(pos.y - 561)
    index(pages.length)
    units(1)
    set({
      name: 'ページ ' + (pages.length + 1),
      x,
      y,
      w: fit ? Math.max(...selected.map((n) => n.x + n.width)) - x + 20 : 210 * mm,
      h: fit ? Math.max(...selected.map((n) => n.y + n.height)) - y + 20 : 297 * mm,
      margin: fit ? 20 : 10 * mm,
      scale: 100,
      hidden: false,
      locked: false,
    })
  }
  return (
    <>
      <button
        title="ページと出力"
        onClick={() => {
          set(undefined)
          ref.current?.showModal()
        }}
      >
        <Printer /> ページと出力
      </button>
      <dialog ref={ref} className="settings" aria-label="ページと出力">
        <div className="row">
          <b>ページと出力</b>
          <button onClick={() => ref.current?.close()}>閉じる</button>
        </div>
        {draft ? (
          <>
            <label>
              ページ名
              <input value={draft.name} onChange={(e) => set({ ...draft, name: e.target.value })} />
            </label>
            <div className="row">
              <select
                aria-label="用紙"
                value=""
                onChange={(e) => {
                  const [a, b] = sizes[e.target.value],
                    k = e.target.value.includes(':') ? 1 : mm
                  units(k)
                  set({ ...draft, w: a * k, h: b * k })
                }}
              >
                <option value="" disabled>
                  用紙を選択
                </option>
                {Object.keys(sizes).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <button onClick={() => set({ ...draft, w: draft.h, h: draft.w })}>縦横入替</button>
              <select
                aria-label="寸法単位"
                value={unit}
                onChange={(e) => units(Number(e.target.value))}
              >
                <option value={1}>px</option>
                <option value={mm}>mm</option>
              </select>
            </div>
            <div className="geometry-fields">
              {(['x', 'y', 'w', 'h', 'margin', 'scale'] as const).map((k, i) => {
                const factor = i >= 2 && i <= 4 ? unit : 1
                return (
                  <label key={k}>
                    {['X', 'Y', '幅', '高さ', '余白', '縮尺 (%)'][i]}
                    <input
                      type="number"
                      key={unit + ':' + draft.w + ':' + draft.h + ':' + k}
                      defaultValue={+(draft[k] / factor).toFixed(3)}
                      onBlur={(e) => {
                        if (e.target.value !== e.target.defaultValue)
                          set({ ...draft, [k]: Number(e.target.value) * factor })
                      }}
                    />
                  </label>
                )
              })}
            </div>
            <button
              onClick={() => {
                if (!pageSchema.safeParse(draft).success) {
                  alert('座標は整数、余白は用紙の半分未満、縮尺は1〜1000%にしてください')
                  return
                }
                const a = pages.slice()
                a[at] = draft
                save(a)
              }}
            >
              ページを適用
            </button>
          </>
        ) : (
          <>
            <div className="row">
              <button onClick={() => add(false)}>ページ追加</button>
              <button disabled={!selected.length} onClick={() => add(true)}>
                選択を囲む
              </button>
            </div>
            <small>
              出力は編集中のグラフの簡易図です。文字と直線で表し、画像や参照レイヤーは含みません。
            </small>
            {pages.map((p, i) => {
              function patch(changes: Partial<Sheet>) {
                save(pages.map((v, j) => (i === j ? { ...v, ...changes } : v)))
              }
              return (
                <section key={i}>
                  <button
                    onClick={() => {
                      ref.current?.close()
                      void flow.fitBounds(frame(p), { padding: 0.15 })
                    }}
                  >
                    {p.name} · {Math.round(p.w)} × {Math.round(p.h)}
                  </button>
                  <div className="row">
                    <button
                      disabled={p.locked}
                      onClick={() => {
                        index(i)
                        set(p)
                      }}
                    >
                      編集
                    </button>
                    <button onClick={() => patch({ locked: !p.locked })}>
                      {p.locked ? '解除' : '固定'}
                    </button>
                    <button onClick={() => patch({ hidden: !p.hidden })}>
                      {p.hidden ? '表示' : '非表示'}
                    </button>
                    <button disabled={p.locked} onClick={() => save(pages.filter((x) => x !== p))}>
                      削除
                    </button>
                  </div>
                  <div className="row">
                    {['SVG', 'PNG', 'PDF'].map((t) => (
                      <button
                        key={t}
                        onClick={() => output(doc, p, t).catch((e) => alert(String(e)))}
                      >
                        {t === 'PDF' ? '印刷 / PDF' : t}
                      </button>
                    ))}
                  </div>
                </section>
              )
            })}
          </>
        )}
      </dialog>
    </>
  )
}
