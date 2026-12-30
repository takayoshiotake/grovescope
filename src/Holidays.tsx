import { useRef, useState } from 'react'
export function Holidays({ days, save }: { days: string[]; save: (days: string[]) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, set] = useState<string[]>([])
  return (
    <>
      <button
        onClick={() => {
          set(days)
          dialog.current?.showModal()
        }}
      >
        休日
      </button>
      <dialog ref={dialog} className="settings" aria-label="休日の設定">
        <b>追加の休日</b>
        <small>
          日単位では土日を網掛けします。追加日はこの Canvas に保存し、予定期間には含めます。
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
        <div className="row">
          <button onClick={() => dialog.current?.close()}>キャンセル</button>
          <button
            className="save"
            onClick={() => {
              save(selected)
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
