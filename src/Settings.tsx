import { useEffect, useRef, useState } from 'react'
import { Settings2 } from 'lucide-react'
const key = 'grovescope.display.v1'
const options = {
  dark: 'ダークモード',
  dense: 'コンパクト表示',
  snap: 'グリッドに吸着',
  align: 'ノードと寸法に吸着',
  spacing: '等間隔に吸着',
  magnet: 'ガイドに吸着',
  showGuides: 'ガイドラインを表示',
  orthogonal: '直交線',
  overview: 'ミニマップ',
}
type Settings = Record<keyof typeof options, boolean> & { grid: number }
export function useSettings() {
  const [settings, set] = useState<Settings>(() => {
    const defaults = {
      dark: false,
      dense: false,
      snap: false,
      grid: 20,
      align: true,
      spacing: true,
      magnet: true,
      showGuides: true,
      orthogonal: false,
      overview: false,
    }
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? '{}')
      if ([5, 10, 20, 25, 40, 50, 100].includes(raw.grid)) defaults.grid = raw.grid
      for (const name of Object.keys(options) as (keyof typeof options)[])
        if (typeof raw[name] === 'boolean') defaults[name] = raw[name]
    } catch {}
    return defaults
  })
  const [temporary, warn] = useState(false)
  useEffect(() => {
    document.documentElement.dataset.theme = settings.dark ? 'dark' : 'light'
    document.documentElement.dataset.density = settings.dense ? 'dense' : 'normal'
    try {
      localStorage.setItem(key, JSON.stringify(settings))
    } catch {
      warn(true)
    }
  }, [settings])
  return { settings, set, temporary }
}
export function DisplaySettings({ settings, set, temporary }: ReturnType<typeof useSettings>) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button title="表示設定" aria-label="表示設定" onClick={() => ref.current?.showModal()}>
        <Settings2 />
        <span>表示設定</span>
      </button>
      <dialog ref={ref} className="settings" aria-label="表示設定">
        <div className="row">
          <b>表示設定</b>
          <button className="save" onClick={() => ref.current?.close()}>
            完了
          </button>
        </div>
        {(Object.keys(options) as (keyof typeof options)[]).map((k) => (
          <label className="row" key={k}>
            {options[k]}
            <input
              type="checkbox"
              checked={settings[k]}
              onChange={(e) => set({ ...settings, [k]: e.target.checked })}
            />
          </label>
        ))}
        <label className="row">
          グリッド間隔
          <select
            value={settings.grid}
            onChange={(e) => set({ ...settings, grid: Number(e.target.value) })}
          >
            {[5, 10, 20, 25, 40, 50, 100].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <small>{temporary ? 'このタブ内だけで有効です。' : 'このブラウザに保存します。'}</small>
        <b>グラフの操作</b>
        <dl>
          {[
            ['吸着を一時解除', 'Alt'],
            ['子を追加', 'Tab'],
            ['兄弟を追加', 'Enter'],
            ['本文を編集', 'F2'],
            ['入力からグラフに戻る', 'Esc'],
            ['複製', 'Ctrl / ⌘ + D'],
            ['範囲選択', 'Shift + ドラッグ'],
            ['操作メニュー', '右クリック'],
          ].map(([a, b]) => (
            <div className="row" key={a}>
              <dt>{a}</dt>
              <dd>{b}</dd>
            </div>
          ))}
        </dl>
      </dialog>
    </>
  )
}
