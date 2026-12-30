import { expect, test, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'

const app = pathToFileURL('dist/index.html').href
const folder = 'https://github.com/example/project/tree/main/docs'
const api = 'https://api.github.com/repos/example/project'
async function mockFolder(page: Page, broken = false) {
  await page.route('https://api.github.com/**', async route => {
    const path = route.request().url().slice(api.length)
    const headers = { 'Access-Control-Allow-Origin': '*' }
    if (path === '/contents/docs?ref=main')
      return route.fulfill({ headers, json: [
        { name: 'b.canvas', type: 'file', sha: 'b'.repeat(40), size: 20 },
        { name: 'a.canvas', type: 'file', sha: 'a'.repeat(40), size: 20 },
        { name: 'skip.canvas', type: 'dir' },
        { name: 'README.md', type: 'file' },
      ] })
    if (!/^\/git\/blobs\/[ab]{40}$/.test(path)) return route.abort()
    return route.fulfill({ headers, body: broken && path.endsWith('b') ? '{' :
      JSON.stringify({ nodes: [{ type: 'text', text: 'Hello', id: 'one', x: 0, y: 0, width: 240, height: 120 }], edges: [] }) })
  })
}

test('GitHub link opens a sorted workspace and allows switching', async ({ page }) => {
  await mockFolder(page)
  await page.goto(app + '?github=' + encodeURIComponent(folder))
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await page.getByTitle('ワークスペース', { exact: true }).click()
  const files = page.getByLabel('編集するファイル')
  await expect(files.locator('option')).toHaveText(['a.canvas', 'b.canvas'])
  await files.selectOption('1')
  await expect(files).toHaveValue('1')
})

test('manual import rejects another host and reports invalid canvases', async ({ page }) => {
  await mockFolder(page, true)
  await page.goto(app)
  await page.getByTitle('ワークスペース', { exact: true }).click()
  await page.getByText('GitHubから開く').click()
  const input = page.getByLabel('公開フォルダのURL')
  await input.fill('https://github.com.example.org/user/project')
  await page.getByText('フォルダを読み込む').click()
  await expect(page.locator('.layers [role=alert]')).toContainText('形式')
  await input.fill(folder)
  await page.getByText('フォルダを読み込む').click()
  await expect(page.locator('.layers [role=alert]')).toContainText('b.canvas')
  await expect(page.getByLabel('編集するファイル').locator('option')).toHaveText(['a.canvas'])
})

test('select a repository, detect its default Canvas and reopen from history', async ({page}) => {
  await mockFolder(page)
  await page.route('https://api.github.com/**', async route => {
    const url = new URL(route.request().url())
    const data: Record<string, unknown> = {
      '/users/example/repos': [{full_name:'example/project', default_branch:'main'}],
      '/repos/example/project/contents': [{name:'.grovescope',type:'dir'}],
      '/repos/example/project/contents/.grovescope/workspace.json': {
        content: Buffer.from(JSON.stringify({version:1,defaultCanvas:'docs/b.canvas'})).toString('base64')
      },
      '/repos/example/project/branches': [{name:'main'}]
    }
    if (!data[url.pathname]) return route.fallback()
    await route.fulfill({json:data[url.pathname],headers:{'Access-Control-Allow-Origin':'*'}})
  })
  await page.goto(app)
  async function picker() {
    await page.getByTitle('ワークスペース', {exact:true}).click()
    await page.getByText('GitHubから開く').click()
  }
  await picker()
  await page.getByLabel('ユーザー名・組織名').fill('example')
  await page.getByText('公開リポジトリを探す').click()
  await page.getByLabel('リポジトリ', {exact:true}).selectOption({label:'example/project'})
  await page.getByText('このフォルダを開く').click()
  await expect(page.locator('.layers')).not.toBeVisible()
  await picker()
  await expect(page.getByLabel('編集するファイル').locator('option').first()).toHaveText('b.canvas')
  await page.getByTitle('お気に入りを切り替え').click()
  await page.getByText('履歴を消去').click()
  await page.getByText('example/project/tree/main/docs', {exact:true}).click()
  await expect(page.locator('.layers')).not.toBeVisible()
})

test('authorized workspaces open from a manifest without storing private locations', async ({page}) => {
  const local = 'http://127.0.0.1:4174'
  const routes: Record<string,unknown> = {
    '/api/user': {login:'octo'},
    '/api/user/installations': {installations:[{id:7}]},
    '/api/user/installations/7/repositories': {repositories:[
      {full_name:'org/empty',default_branch:'main'},
      {full_name:'org/private',default_branch:'main'}
    ]},
    '/api/repos/org/private/contents/.grovescope/workspace.json': {
      content: Buffer.from(JSON.stringify({version:1,name:'開発',defaultCanvas:'docs/map.canvas'})).toString('base64')
    },
    '/api/repos/org/private/contents/docs': [{name:'map.canvas',type:'file',size:120,sha:'a'.repeat(40)}],
    ['/api/repos/org/private/git/blobs/'+'a'.repeat(40)]: {nodes:[{type:'text',text:'plan',id:'one',x:0,y:0,width:240,height:120}],edges:[]}
  }
  await page.route(local+'/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({path:'dist/index.html',contentType:'text/html'})
    if (!routes[path]) return route.fulfill({status:404})
    expect(route.request().headers()['x-grovescope']).toBe('1')
    return route.fulfill({json:routes[path]})
  })
  await page.goto(local+'/?account=1')
  await page.getByText('開発 · org/private').click()
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  expect(await page.evaluate(() => localStorage.getItem('grovescope.recent'))).toBeNull()
})

test('connect, choose repositories, refresh and sign out', async ({page}) => {
  const local = 'http://127.0.0.1:4174'
  let signedIn = false
  await page.route(local+'/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({path:'dist/index.html',contentType:'text/html'})
    if (path === '/logout') return route.fulfill({status:204})
    if (!signedIn) return route.fulfill({status:401})
    if (path === '/api/user') return route.fulfill({json:{login:'octo'}})
    return route.fulfill({json:{installations:[]}})
  })
  await page.goto(local+'/?account=1')
  const connect = page.getByRole('button',{name:'GitHubと連携'})
  await expect(connect).toBeVisible()
  await expect(page.getByText('ログアウト')).toHaveCount(0)
  signedIn = true
  await page.evaluate(() => new BroadcastChannel('grovescope.github').postMessage('refresh'))
  await expect(page.getByText('GitHub 連携済み · @octo')).toBeVisible()
  await expect(page.getByText('連携するリポジトリを選ぶ')).toHaveAttribute('href','/install')
  await page.getByText('ログアウト').click()
  await expect(connect).toBeVisible()
})
