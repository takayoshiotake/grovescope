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

export async function githubFiles(input: string, signal: AbortSignal) {
  const { root, listing } = githubFolder(input)
  const data = await (await request(listing, signal)).json()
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
    const response = await request(root + '/git/blobs/' + entry.sha, signal, true)
    files.push(new File([await response.blob()], entry.name))
  }
  return files
}
