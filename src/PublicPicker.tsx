import { useEffect, useRef, useState } from 'react'
import { publicChoices, publicUrl } from './github'

type Location = { owner:string; repo:string; branch:string; folders:string[]; page:number }
type Listing = Location & { choices:string[]; next:boolean }

export function PublicPicker({ choose }: { choose:(url:string) => void }) {
  const [input, setInput] = useState('')
  const [listing, show] = useState<Listing>()
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function load(place: Location) {
    controller.current?.abort()
    const task = new AbortController()
    controller.current = task
    wait(true)
    report('')
    const timer = setTimeout(() => task.abort(),30000)
    try {
      const {owner,repo,branch,folders,page} = place
      const result = await publicChoices(owner,repo,branch,folders,page,task.signal)
      if (task === controller.current) show({...place,...result})
    } catch (e) {
      if (task === controller.current) report(task.signal.aborted ? '取得を中止しました' : String(e))
    } finally {
      clearTimeout(timer)
      if (task === controller.current) wait(false)
    }
  }
  const label = listing?.branch ? '子フォルダ' : listing?.repo ? 'ブランチ' : '公開リポジトリ'
  return <details>
    <summary>所有者名から探す</summary>
    <label>ユーザー名または組織名
      <input value={input} disabled={busy} autoCapitalize="none"
        onChange={e => { setInput(e.target.value); show(undefined); report('') }}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (input.trim()) void load({owner:input.trim(),repo:'',branch:'',folders:[],page:1})
          }
        }} />
    </label>
    <div>
      <button type="button" disabled={busy || !input.trim()}
        onClick={() => load({owner:input.trim(),repo:'',branch:'',folders:[],page:1})}>公開一覧を取得</button>
      {busy && <button type="button" onClick={() => controller.current?.abort()}>中止</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {listing && <fieldset disabled={busy} style={{minWidth:0}}>
      <legend style={{overflowWrap:'anywhere'}}>{[listing.owner,listing.repo,listing.branch,...listing.folders].filter(Boolean).join(' / ')}</legend>
      {listing.repo && <button type="button" onClick={() => {
        if (listing.folders.length) void load({...listing,folders:listing.folders.slice(0,-1)})
        else if (listing.branch) void load({...listing,branch:'',page:1})
        else void load({...listing,repo:'',page:1})
      }}>一つ上へ</button>}
      {listing.choices.length ? <select key={JSON.stringify(listing)} aria-label={label} defaultValue=""
        style={{maxWidth:'100%'}} onChange={e => {
          const value = e.target.value
          e.target.value = ''
          if (!value) return
          const part = !listing.repo ? {repo:value} : !listing.branch ? {branch:value}
            : {folders:[...listing.folders,value]}
          void load({...listing,...part,page:1})
        }}>
        <option value="">{label}を選択</option>
        {listing.choices.map(name => <option key={name} value={name}>{name}</option>)}
      </select> : <small>{label}なし</small>}
      {listing.page > 1 && <button type="button" onClick={() => load({...listing,page:listing.page-1})}>前の100件</button>}
      {listing.next && <button type="button" onClick={() => load({...listing,page:listing.page+1})}>次の100件</button>}
      {listing.branch && <button type="button" onClick={() =>
        choose(publicUrl(listing.owner,listing.repo,listing.branch,listing.folders))}>この場所を指定</button>}
    </fieldset>}
  </details>
}
