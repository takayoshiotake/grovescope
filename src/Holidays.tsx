import { useRef, useState } from 'react'
export function Holidays({ days, exceptions, save }: { days: string[]; exceptions: string[]; save: (days: string[], working: string[]) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, set] = useState<string[]>([])
  const [working, change] = useState<string[]>([])
  return (
    <>
      <button
        onClick={() => {
          change(exceptions)
          set(days)
          dialog.current?.showModal()
        }}
      >
        休日
      </button>
      <dialog ref={dialog} className="settings" aria-label="休日の設定">
        <b>追加の休日</b>
        <small>
          土日と追加休日を休みとし、例外稼働日を優先します。予定の移動は暦日のままです。
        </small>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            const date = String(new FormData(e.currentTarget).get('day'))
            if (date && !selected.includes(date)) set([...selected, date].sort())
            e.currentTarget.reset()
          }}
        >
          <input type="date" aria-label="追加する休日" name="day" required />
          <button>追加</button>
        </form>
        {selected.map((d) => (
          <div className="row" key={d}>
            {d}
            <button aria-label={d + 'を除外'} onClick={() => set(selected.filter((x) => x !== d))}>
              除外
            </button>
          </div>
        ))}
        <b>例外稼働日</b>
        <form className="row" onSubmit={e => {
          e.preventDefault()
          const date = String(new FormData(e.currentTarget).get('working'))
          if (date && !working.includes(date)) change([...working,date].sort())
          e.currentTarget.reset()
        }}>
          <input type="date" name="working" aria-label="追加する稼働日" required />
          <button>稼働日に追加</button>
        </form>
        {working.map(date => <div className="row" key={date}>
          {date}
          <button aria-label={date + 'の稼働指定を解除'} onClick={() => change(working.filter(d => d !== date))}>解除</button>
        </div>)}
        <div className="row">
          <button onClick={() => dialog.current?.close()}>キャンセル</button>
          <button
            className="save"
            onClick={() => {
              save(selected, working)
              dialog.current?.close()
            }}
          >
            休日を反映
          </button>
        </div>
      </dialog>
    </>
  )
}
