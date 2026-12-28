import { MetaFields } from './Views'
import { type workSummary, title, relations, type Meta } from './work'
import { ArrowDownToLine, ArrowUpToLine, Trash2, X } from 'lucide-react'
import { WorkCard, colors, sides } from './graph'
import type { Card, Line } from './canvas/document'

export const names = { text: 'テキスト', file: 'ファイル', group: 'グループ', link: 'リンク' }
export function Inspector({
  card: n,
  line: e,
  patch,
  reorder,
  close,
  del,
  copy,
  expand,
  count,
  update,
  relate,
  child,
  tools,
  summary,
  dependencies,
  jump,
}: {
  card?: Card
  line?: Line
  patch: (key: string, value: string | undefined) => void
  reorder: (front: boolean) => void
  close: () => void
  copy: () => void
  update: (m: Meta) => void
  relate: (k: string) => void
  summary?: ReturnType<typeof workSummary>
  dependencies?: Card[]
  jump: (n: Card) => void
  tools: React.ReactNode
  child: () => void
  count: number
  expand: () => void
  del: () => void
}) {
  const item = n ?? e!
  const field = (key: string, title: string, optional = false) => (
    <label>
      {title}
      <input
        value={String(item[key] ?? '')}
        onChange={(ev) => patch(key, optional && !ev.target.value ? undefined : ev.target.value)}
      />
    </label>
  )
  const select = (key: string, title: string, options: string[]) => (
    <label>
      {title}
      <select
        value={String(item[key] ?? '')}
        onChange={(ev) => patch(key, ev.target.value || undefined)}
      >
        <option value="">既定</option>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  )
  return (
    <aside>
      <div className="row">
        <b>{count > 1 ? count + ' 件' : n ? names[n.type] : '接続線'}</b>
        {!!count && <button onClick={copy}>コピー</button>}
        <button className="danger" onClick={del}>
          <Trash2 />
          削除
        </button>
        <button onClick={close} aria-label="閉じる">
          <X />
        </button>
      </div>
      {tools}
      {count <= 1 && (
        <>
          {n && summary && <WorkCard n={n} info={summary} />}
          {!!dependencies?.length && (
            <div className="prerequisites">
              <b>前提作業</b>
              {dependencies.map((d) => (
                <button key={d.id} onClick={() => jump(d)}>
                  → {title(d)}
                </button>
              ))}
            </div>
          )}
          {n && <button onClick={child}>＋ 子を追加</button>}
          {n?.type === 'text' && (
            <div>
              <div className="row">
                <label htmlFor="primary">Markdown</label>
                <button onClick={expand}>拡大編集</button>
              </div>
              <textarea
                id="primary"
                placeholder="内容を入力…"
                value={n.text}
                onChange={(ev) => patch('text', ev.target.value)}
              />
            </div>
          )}
          {n?.type === 'group' && (
            <>
              {field('label', 'グループ名', true)}
              {field('background', '背景画像のパス', true)}
              {select('backgroundStyle', '背景の表示方法', ['cover', 'ratio', 'repeat'])}
            </>
          )}
          {n?.type === 'file' && (
            <>
              {field('file', 'ファイルパス')}
              {field('subpath', '見出し・ブロック（# から）', true)}
            </>
          )}
          {(n?.type === 'file' || n?.type === 'group') && (
            <small>外部ファイルはパスのみ保持します。</small>
          )}
          {n?.type === 'link' && field('url', 'URL')}
          {n && <MetaFields n={n} update={update} />}
          {e && (
            <label>
              関係
              <select value={e.grovescope?.type ?? ''} onChange={(ev) => relate(ev.target.value)}>
                <option value="">通常の線</option>
                {Object.entries(relations).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
          {e && (
            <>
              {field('label', 'ラベル', true)}
              <div className="ends">
                {select('fromSide', '始点', sides)}
                {select('toSide', '終点', sides)}
                {select('fromEnd', '始点の形', ['none', 'arrow'])}
                {select('toEnd', '終点の形', ['none', 'arrow'])}
              </div>
            </>
          )}
          <div className="row palette">
            <button title="色を解除" onClick={() => patch('color', undefined)}>
              ×
            </button>
            {Object.entries(colors).map(([id, color]) => (
              <button
                title={'色 ' + id}
                key={id}
                style={{ background: color }}
                aria-pressed={item.color === id}
                onClick={() => patch('color', id)}
              />
            ))}
            <input
              type="color"
              aria-label="カスタム色"
              value={item.color?.startsWith('#') ? item.color : '#31785d'}
              onChange={(ev) => patch('color', ev.target.value)}
            />
          </div>
          {n && (
            <div className="row">
              <button onClick={() => reorder(true)}>
                <ArrowUpToLine />
                最前面
              </button>
              <button onClick={() => reorder(false)}>
                <ArrowDownToLine />
                最背面
              </button>
            </div>
          )}
        </>
      )}
    </aside>
  )
}
