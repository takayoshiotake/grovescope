import { safePart, workspace, configPath, type Workspace } from './workspace.ts'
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

async function request(url: string, signal: AbortSignal, raw = false) {
  const response = await fetch(url, {
    signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    headers: { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
  })
  if (response.status === 403 || response.status === 429)
    throw Error('GitHub のアクセス制限です。時間をおいて再試行してください。')
  if (response.status === 404)
    throw Error('公開リポジトリ、ブランチ、フォルダ名を確認してください。')
  if (!response.ok) throw Error('GitHub から取得できませんでした（' + response.status + '）')
  return response
}

type Entry = { name: string; type: string; sha: string; size: number }

export async function githubWorkspace(input: string, signal: AbortSignal) {
  const { root, listing } = githubFolder(input)
  async function list(folder = ''): Promise<Entry[]> {
    const url = new URL(listing)
    if (folder) url.pathname += '/' + folder.split('/').map(encodeURIComponent).join('/')
    const data = await (await request(url.href, signal)).json()
    if (!Array.isArray(data)) throw Error('ファイルではなくフォルダを指定してください')
    if (data.length >= 1000) throw Error('項目が多いため、より小さなフォルダを選んでください')
    return data
  }
  async function blob(entry: Entry) {
    if (!/^[a-f0-9]{40,64}$/i.test(entry.sha)) throw Error('GitHub の応答が不正です')
    const response = await request(root + '/git/blobs/' + entry.sha, signal, true)
    return response.blob()
  }
  const top = await list()
  let config: Workspace | undefined
  if (top.some(e => e.type === 'dir' && e.name === '.grovescope')) {
    const manifest = (await list('.grovescope')).find(e => e.type === 'file' && e.name === 'workspace.json')
    if (manifest) {
      if (manifest.size > 65536) throw Error(configPath + ' が大きすぎます')
      config = workspace(await (await blob(manifest)).text())
    }
  }
  const entries: Entry[] = []
  for (const folder of config?.folders ?? ['']) {
    for (const e of folder ? await list(folder) : top) {
      if (e.type === 'file' && safePart(e.name) &&
          (/\.canvas$/i.test(e.name) || (config && /\.md$/i.test(e.name))))
        entries.push({ ...e, name: folder ? folder + '/' + e.name : e.name })
    }
  }
  if (!entries.length) throw Error('直下に .canvas がありません')
  if (entries.length > 40 || entries.reduce((sum, e) => sum + e.size, 0) > 20 * 1024 * 1024)
    throw Error('一度に読み込めるのは40ファイル、合計20 MiBまでです')
  const files = new Map<string, File>()
  for (const entry of entries)
    files.set(entry.name, new File([await blob(entry)], entry.name.split('/').pop()!))
  return { files, config }
}

export async function githubFiles(input: string, signal: AbortSignal) {
  return [...(await githubWorkspace(input, signal)).files.values()]
}

export async function publicChoices(owner: string, repo: string, branch: string,
  folders: string[], page: number, signal: AbortSignal) {
  const valid = (s:string) => /^[\w.-]+$/.test(s) && s !== '.' && s !== '..'
  if (!valid(owner) || (repo && !valid(repo)) || !folders.every(safePart))
    throw Error('所有者名・リポジトリ名・フォルダを確認してください')
  const root = 'https://api.github.com'
  const query = '?per_page=100&page=' + page
  const target = !repo ? root + '/users/' + owner + '/repos' + query
    : !branch ? root + '/repos/' + owner + '/' + repo + '/branches' + query
    : githubFolder(publicUrl(owner,repo,branch,folders)).listing
  const response = await request(target,signal)
  const data: unknown = await response.json()
  if (!Array.isArray(data)) throw Error('一覧を取得できません')
  if (branch && data.length >= 1000) throw Error('項目が多いためフォルダの URL を直接指定してください')
  const choices: string[] = []
  for (const entry of data) {
    if (typeof entry?.name !== 'string' || !entry.name) continue
    if (branch && (entry.type !== 'dir' || !safePart(entry.name))) continue
    if (!repo && !valid(entry.name)) continue
    choices.push(entry.name)
  }
  return { choices, next: !branch && (response.headers.get('link')?.includes('rel="next"') ?? data.length === 100) }
}

export function publicUrl(owner:string, repo:string, branch:string, folders:string[]) {
  return 'https://github.com/' + [owner,repo,'tree',branch,...folders].map(encodeURIComponent).join('/')
}
