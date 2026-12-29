import { useState, useRef } from 'react'
import { ListFilter } from 'lucide-react'
import { statuses } from './work'
import { changeTag, type Filter } from './filter'
import type { Document } from './canvas/document'
export function Filters({
  doc,
  filter,
  set,
  apply,
  reset,
  active,
  count,
}: {
  doc: Document
  filter: Filter
  set: (v: Filter) => void
  apply: (d: Document) => void
  reset: () => void
  active: boolean
  count: number
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [from, pick] = useState(''),
    [to, name] = useState('')
  const nodes = doc.nodes ?? []
  const tags = [...new Set(nodes.flatMap((n) => n.grovescope?.tags ?? []))].sort()
  const owners = [
    ...new Set(nodes.map((n) => n.grovescope?.task?.assignee).filter((s): s is string => !!s)),
  ].sort()
  const style = doc.tagStyles?.find((t) => t.name === from) ?? {
    name: from,
    color: '#2589a1',
    indicator: false,
  }
  function change(next: typeof style) {
    apply({ ...doc, tagStyles: [...(doc.tagStyles ?? []).filter((t) => t.name !== from), next] })
  }
  function rename(next: string) {
    if (!from || !tags.includes(from)) return
    if (!next && !confirm('すべてのノードから「' + from + '」を外しますか？')) return
    if (
      next &&
      tags.includes(next) &&
      !confirm('「' + from + '」を「' + next + '」に統合しますか？')
    )
      return
    apply(changeTag(doc, from, next))
    reset()
    pick('')
    name('')
  }
  return (
    <>
      <button
        title="絞り込みとタグ管理"
        aria-label="絞り込みとタグ管理"
        aria-pressed={active}
        onClick={() => {
          pick('')
          name('')
          dialog.current?.showModal()
        }}
      >
        <ListFilter />
        {active ? count + '件' : '絞り込み'}
      </button>
      {active && (
        <button onClick={reset} title="条件を解除">
          解除
        </button>
      )}
      <dialog className="settings" ref={dialog} aria-label="絞り込みとタグ管理">
        <div className="row">
          <b>絞り込み · {count} 件</b>
          <button className="save" onClick={() => dialog.current?.close()}>
            完了
          </button>
        </div>
        <label>
          タグ
          <select value={filter.tag} onChange={(e) => set({ ...filter, tag: e.target.value })}>
            <option value="">すべて</option>
            {tags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          担当者
          <select value={filter.owner} onChange={(e) => set({ ...filter, owner: e.target.value })}>
            <option value="">すべて</option>
            {owners.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          状態
          <select
            value={filter.status}
            onChange={(e) => set({ ...filter, status: e.target.value })}
          >
            <option value="">すべて</option>
            {Object.entries(statuses).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="tick">
          <input
            type="checkbox"
            checked={filter.ready}
            onChange={(e) => set({ ...filter, ready: e.target.checked })}
          />
          着手可能な作業
        </label>
        <button onClick={reset}>検索と条件を解除</button>
        <details>
          <summary>タグ管理</summary>
          <small>ファイル内の全ノードが対象です。元に戻す操作で取り消せます。</small>
          <label>
            変更するタグ
            <select
              value={from}
              onChange={(e) => {
                pick(e.target.value)
                name('')
              }}
            >
              <option value="">選択</option>
              {tags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          {from && tags.includes(from) && (
            <div className="row">
              <label>
                タグ色
                <input
                  type="color"
                  value={style.color}
                  onChange={(e) => change({ ...style, color: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={style.indicator}
                  onChange={(e) => change({ ...style, indicator: e.target.checked })}
                />
                縮小時も表示
              </label>
            </div>
          )}
          <label>
            新しい名前
            <input type="text" value={to} onChange={(e) => name(e.target.value)} />
          </label>
          <div className="row">
            <button className="danger" disabled={!from} onClick={() => rename('')}>
              一括解除
            </button>
            <button
              className="save"
              disabled={!from || !to.trim() || to.trim() === from || /[,、，]/.test(to)}
              onClick={() => rename(to.trim())}
            >
              {tags.includes(to.trim()) ? '統合' : '名前を変更'}
            </button>
          </div>
        </details>
      </dialog>
    </>
  )
}
