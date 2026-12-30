const invalid = 'https://github.com/所有者/リポジトリ/tree/ブランチ/フォルダ の形式で入力してください'

export function githubFolder(input: string) {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    throw Error(invalid)
  }
  if (url.origin !== 'https://github.com' || url.username || url.password) throw Error(invalid)
  const [owner, repo, kind, ref, ...path] = url.pathname.replace(/\/+$/, '').slice(1).split('/')
  if (![owner, repo].every(s => s && /^[\w.-]+$/.test(s)) ||
      (kind !== undefined && (kind !== 'tree' || !ref))) throw Error(invalid)
  const root = 'https://api.github.com/repos/' + owner + '/' + repo
  const folder = path.map(part => encodeURIComponent(decodeURIComponent(part))).join('/')
  const query = ref ? '?ref=' + encodeURIComponent(decodeURIComponent(ref)) : ''
  return { root, listing: root + '/contents' + (folder ? '/' + folder : '') + query }
}

async function request(url: string, signal: AbortSignal, raw = false, account = false, optional = false) {
  const response = await fetch(account ? '/api' + new URL(url).pathname + new URL(url).search : url, {
    signal, credentials: account ? 'same-origin' : 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    headers: { ...(account ? { 'X-Grovescope': '1' } : {}), Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
  })
  if (optional && response.status === 404) return response
  if (response.status === 401) throw Error('GitHubに再ログインしてください')
  if (response.status === 403 || response.status === 429)
    throw Error('GitHub のアクセス制限です。時間をおいて再試行してください。')
  if (response.status === 404)
    throw Error('アクセス権、リポジトリ、ブランチ、フォルダ名を確認してください。')
  if (!response.ok) throw Error('GitHub から取得できませんでした（' + response.status + '）')
  return response
}

type Entry = { name: string; type: string; sha: string; size: number }

export async function githubFiles(input: string, signal: AbortSignal, account = false) {
  const { root, listing } = githubFolder(input)
  const data = await (await request(listing, signal, false, account)).json()
  if (!Array.isArray(data)) throw Error('ファイルではなくフォルダを指定してください')
  if (data.length >= 1000) throw Error('項目が多いため、より小さなフォルダを選んでください')
  const entries: Entry[] = data.filter(e => e.type === 'file' && /\.canvas$/i.test(e.name))
  if (!entries.length) throw Error('直下に .canvas がありません')
  if (entries.length > 40 || entries.reduce((sum, e) => sum + e.size, 0) > 20 * 1024 * 1024)
    throw Error('一度に読み込めるのは40ファイル、合計20 MiBまでです')
  // Fetch the exact blobs listed, even if the branch advances during import.
  const files = []
  for (const entry of entries) {
    if (!/^[a-f0-9]{40,64}$/i.test(entry.sha)) throw Error('GitHub の応答が不正です')
    const response = await request(root + '/git/blobs/' + entry.sha, signal, true, account)
    files.push(new File([await response.blob()], entry.name))
  }
  return files
}

export const companion = location.origin === 'http://127.0.0.1:4174'
export type Repo = { full_name: string; default_branch: string }
export async function githubData(route: string, account: boolean, signal: AbortSignal, optional = false) {
  const response = await request('https://api.github.com' + route, signal, false, account, optional)
  if (optional && response.status === 404) return null
  return response.json()
}

export async function repositories(owner: string, account: boolean, signal: AbortSignal) {
  async function pages(route: string, key?: string) {
    const rows = []
    for (let i = 1; ; i++) {
      const data = await githubData(route + '?per_page=100&page=' + i, account, signal)
      const batch = key ? data[key] : data
      rows.push(...batch)
      if (batch.length < 100) return rows
    }
  }
  if (!account) {
    if (!/^[\w-]+$/.test(owner)) throw Error('ユーザー名または組織名を入力してください')
    return pages('/users/' + owner + '/repos')
  }
  const repos = []
  for (const app of await pages('/user/installations', 'installations'))
    repos.push(...await pages('/user/installations/' + app.id + '/repositories', 'repositories'))
  return repos
}

export function workspacePath(config: {version: number; defaultCanvas: string; name?: string}) {
  const path = config?.defaultCanvas
  if (config?.version !== 1 || typeof path !== 'string' || !/\.canvas$/i.test(path) ||
      path.includes('\\') || path.split('/').some(s => !s || s === '.' || s === '..'))
    throw Error('workspace.json の defaultCanvas を確認してください')
  return path.split('/')
}

export function remember(url: string, favorite = false) {
  try {
    const key = favorite ? 'grovescope.pins' : 'grovescope.recent'
    const list: string[] = JSON.parse(localStorage.getItem(key) || '[]')
    const next = list.filter(item => item !== url)
    if (!(favorite && list.includes(url))) next.unshift(url)
    localStorage.setItem(key, JSON.stringify(next.slice(0, 12)))
  } catch { /* Storage may be disabled. */ }
}
