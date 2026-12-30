import { useEffect, useRef, useState } from 'react'
import { companion, githubData, remember, repositories, workspacePath, type Repo } from './github'

function decodeConfig(content: string) {
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(content), c => c.charCodeAt(0))))
}

function stored(key: string): string[] {
  try {
    const data = JSON.parse(localStorage.getItem('grovescope.' + key) || '[]')
    return Array.isArray(data) ? data.filter(x => typeof x === 'string') : []
  } catch { return [] }
}

export function GithubPicker({ open, disabled }: {
  open: (url: string, account: boolean, preferred?: string) => void
  disabled: boolean
}) {
  const [login, setLogin] = useState('')
  const [checking, setChecking] = useState(companion)
  const [notice, setNotice] = useState('')
  const [empty, setEmpty] = useState(false)
  const [owner, setOwner] = useState('')
  const [found, setFound] = useState<{ name: string; url: string; file: string }[]>([])
  const [scanned, setScanned] = useState(0)
  const [filter, setFilter] = useState('')
  const [repos, setRepos] = useState<Repo[]>([])
  const [repo, setRepo] = useState('')
  const [branches, setBranches] = useState<string[]>([])
  const [branch, setBranch] = useState('')
  const [path, setPath] = useState<string[]>([])
  const [dirs, setDirs] = useState<string[]>([])
  const [files, setFiles] = useState<string[]>([])
  const [preferred, setPreferred] = useState('')
  const [account, setAccount] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [pins, setPins] = useState(() => stored('pins'))
  const [recent, setRecent] = useState(() => stored('recent'))
  const job = useRef<AbortController | null>(null)
  const address = (name: string, ref: string, parts: string[]) =>
    'https://github.com/' + name + '/tree/' + [ref, ...parts].map(encodeURIComponent).join('/')

  async function run(fn: (s: AbortSignal) => Promise<void>) {
    if (job.current) return
    const task = new AbortController()
    job.current = task
    setBusy(true)
    setMessage('')
    try { await fn(task.signal) }
    catch (e) { if (!task.signal.aborted) setMessage(String(e)) }
    finally { job.current = null; setBusy(false) }
  }
  async function discover(rows: Repo[], start: number, signal: AbortSignal) {
    for (const row of rows.slice(start, start + 10)) {
      const root = '/repos/' + row.full_name + '/contents/.grovescope/workspace.json'
      const data = await githubData(root + '?ref=' + encodeURIComponent(row.default_branch), true, signal, true)
      if (data) {
        try {
          const config = decodeConfig(data.content)
          const parts = workspacePath(config)
          const file = parts.pop()!
          const url = address(row.full_name, row.default_branch, parts)
          const name = typeof config.name === 'string' ? config.name : file
          setFound(prev => [...prev, {name: name + ' · ' + row.full_name, url, file}])
        } catch { /* Malformed manifests remain accessible via the repository picker. */ }
      }
      setScanned(n => n + 1)
    }
  }
  function search(mine: boolean) {
    void run(async signal => {
      setFound([])
      setFilter('')
      setScanned(0)
      setAccount(mine)
      setRepo('')
      setRepos([])
      const rows = await repositories(owner.trim(), mine, signal)
      setRepos(rows.sort((a, b) => a.full_name.localeCompare(b.full_name)))
      if (mine) await discover(rows, 0, signal)
      if (mine) setEmpty(!rows.length)
      if (!mine && !rows.length) setMessage('公開リポジトリがありません')
    })
  }
  function clearSession() {
    setLogin('')
    setRepo('')
    setRepos([])
    setFound([])
    setEmpty(false)
    setAccount(false)
    setMessage('')
  }
  useEffect(() => {
    if (!companion) return () => job.current?.abort()
    const controller = new AbortController()
    async function check() {
      setChecking(true)
      setNotice('')
      try {
        const response = await fetch('/api/user', {
          headers: { 'X-Grovescope': '1' }, signal: controller.signal, cache: 'no-store'
        })
        if (response.status === 401) { clearSession(); return }
        if (!response.ok) throw Error()
        const user = await response.json()
        if (!user.login) throw Error()
        setLogin(user.login)
        search(true)
      } catch {
        if (!controller.signal.aborted) setNotice('接続を確認できません。再度お試しください。')
      } finally { setChecking(false) }
    }
    void check()
    const channel = new BroadcastChannel('grovescope.github')
    channel.onmessage = event => {
      if (!['cancelled', 'refresh'].includes(event.data)) return
      channel.postMessage('received')
      if (event.data === 'cancelled') setNotice('連携を完了できませんでした。もう一度お試しください。')
      else void check()
    }
    return () => { controller.abort(); channel.close(); job.current?.abort() }
  }, [])
  async function logout() {
    try {
      const response = await fetch('/logout', { method: 'POST', headers: { 'X-Grovescope': '1' } })
      if (!response.ok && response.status !== 401) throw Error()
      clearSession()
      setNotice('ログアウトしました。開いたデータは手元に残ります。')
    } catch { setNotice('ログアウトできませんでした。再度お試しください。') }
  }

  async function browse(name: string, ref: string, parts: string[], signal: AbortSignal, detect = false) {
    setFiles([])
    setDirs([])
    setPreferred('')
    setPath(parts)
    setBranch(ref)
    const route = '/repos/' + name + '/contents'
    const query = '?ref=' + encodeURIComponent(ref)
    const list = async (p: string[]) => {
      const suffix = p.length ? '/' + p.map(encodeURIComponent).join('/') : ''
      const rows: { name: string; type: string }[] = await githubData(route + suffix + query, account, signal)
      if (!Array.isArray(rows)) throw Error('フォルダを確認してください')
      setDirs(rows.filter(x => x.type === 'dir').map(x => x.name))
      const names = rows.filter(x => x.type === 'file' && /\.canvas$/i.test(x.name)).map(x => x.name)
      setFiles(names)
      setPath(p)
      return { rows, names }
    }
    const { rows } = await list(parts)
    if (!detect || !rows.some(x => x.name === '.grovescope' && x.type === 'dir')) return
    const config = await githubData(route + '/.grovescope/workspace.json' + query, account, signal)
    const data = decodeConfig(config.content)
    const target = workspacePath(data)
    const file = target.pop()!
    const { names } = await list(target)
    if (!names.includes(file)) throw Error('指定された Canvas がありません')
    setPreferred(file)
    setMessage('ワークスペース · ' + (typeof data.name === 'string' ? data.name : name) + ' · ' + file)
  }
  function select(name: string) {
    const selected = repos.find(r => r.full_name === name)
    if (!selected) return
    void run(async signal => {
      setRepo(name)
      setBranches([selected.default_branch])
      await browse(name, selected.default_branch, [], signal, true)
      const options: {name: string}[] = await githubData('/repos/' + name + '/branches?per_page=100', account, signal)
      setBranches([...new Set([selected.default_branch, ...options.map(b => b.name)])])
    })
  }
  const url = address(repo, branch, path)
  const saved = [...new Set([...pins, ...recent])]
  return <fieldset disabled={disabled || busy} style={{ minWidth: 0, display: 'grid', gap: 8, border: 0, padding: 0 }}>
    <legend>マイワークスペース</legend>
    {companion && <section aria-label="GitHub 連携" style={{display:'grid', gap:8, paddingBlock:8}}>
      {checking ? <small role="status">接続を確認中…</small> : login ? <>
        <b>GitHub 連携済み · @{login}</b>
        {empty && <p>読み取れるリポジトリがありません。GitHub で連携先を選んでください。組織の場合は管理者の承認が必要なことがあります。</p>}
        <a href="/install" target="_blank" rel="noopener noreferrer">
          {empty ? '連携するリポジトリを選ぶ' : 'リポジトリを追加'}
        </a>
        <a href="https://github.com/settings/installations" target="_blank" rel="noopener noreferrer">GitHub でアクセス権を管理</a>
        <div className="row">
          <button onClick={() => search(true)}>一覧を更新</button>
          <button onClick={logout}>ログアウト</button>
        </div>
      </> : <>
        <b>GitHub のワークスペースを開く</b>
        <small>個人や組織のリポジトリを選んで接続します。許可したリポジトリの内容を読み取り、編集結果は手元に保存します。</small>
        <form action="/login" method="post" target="_blank" rel="noopener">
          <button className="save">GitHubと連携</button>
        </form>
        <small>GitHub の認可画面が別タブで開きます。</small>
      </>}
      {notice && <small role="status">{notice}</small>}
    </section>}
    {account && repos.length > 0 && <>
      <small>設定を確認したリポジトリ {scanned} / {repos.length} 件</small>
      {found.length > 0 && <input aria-label="ワークスペースを検索" placeholder="名前で絞り込む" value={filter} onChange={e => setFilter(e.target.value)} />}
      {found.filter(x => x.name.toLowerCase().includes(filter.toLowerCase())).map(x =>
        <button key={x.url} onClick={() => open(x.url, true, x.file)}>{x.name}</button>)}
      {scanned < repos.length && <button onClick={() => run(s => discover(repos, scanned, s))}>次の10件を確認</button>}
    </>}
    {saved.length > 0 && <>
      <small>お気に入り・最近開いた公開フォルダ</small>
      {saved.map(item => <div className="row" key={item}>
        <button onClick={() => open(item, false)} style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{item.replace('https://github.com/', '')}</button>
        <button title="お気に入りを切り替え" onClick={() => { remember(item, true); setPins(stored('pins')) }}>{pins.includes(item) ? '★' : '☆'}</button>
      </div>)}
      <button onClick={() => { localStorage.removeItem('grovescope.recent'); setRecent([]) }}>履歴を消去</button>
    </>}
    <form className="stack-form" onSubmit={e => { e.preventDefault(); search(false) }}>
      <label>ユーザー名・組織名<input required value={owner} onChange={e => setOwner(e.target.value)} /></label>
      <button>公開リポジトリを探す</button>
    </form>
    {repos.length > 0 && <select aria-label="リポジトリ" value={repo} onChange={e => select(e.target.value)}>
      <option value="" disabled>リポジトリを選択</option>
      {repos.map(r => <option key={r.full_name}>{r.full_name}</option>)}
    </select>}
    {repo && <>
      <select aria-label="ブランチ" value={branch} onChange={e => { const ref = e.target.value; void run(s => browse(repo, ref, [], s, true)) }}>
        {branches.map(b => <option key={b}>{b}</option>)}
      </select>
      <b>/{path.join('/')}</b>
      {path.length > 0 && <button onClick={() => run(s => browse(repo, branch, path.slice(0,-1), s))}>上の階層へ</button>}
      {dirs.map(d => <button key={d} onClick={() => run(s => browse(repo, branch, [...path, d], s))}>{d}/</button>)}
      <small>Canvas {files.length}件　{files.join('、')}</small>
      <button className="save" disabled={!files.length} onClick={() => open(url, account, preferred)}>このフォルダを開く</button>
    </>}
    {(busy || message) && <small role="status">{busy ? '検索中…' : message}</small>}
  </fieldset>
}
