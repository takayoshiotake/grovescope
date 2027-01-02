import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const app = pathToFileURL('dist/index.html').href
const paths: Record<string, string> = {
  '.grovescope/workspace.json': JSON.stringify({ version: 1, folders: ['docs', 'brain'], defaultCanvas: 'docs/map.canvas' }),
  'docs/map.canvas': JSON.stringify({ nodes: [
    { type: 'file', id: 'read', file: 'intro.md', x: 0, y: 0, width: 240, height: 130 },
  ], edges: [] }),
  'docs/intro.md': '# Introduction\n\n' + 'Paragraph\n\n'.repeat(60) + '[Plan](plan.md)',
  'docs/plan.md': '# Project plan',
  'brain/map.canvas': JSON.stringify({ nodes:[
    { id:'read', type:'text', text:'Reason', x:0, y:0, width:240, height:130,
      grovescope:{links:[{file:'docs/map.canvas',node:'read'}]} },
  ], edges:[] }),
  'brain/intro.md': '# Other document',
  'examples/sample.canvas': '{}',
}
async function check(page: Page) {
  await expect(page.getByLabel('ファイル名', {exact:true})).toHaveValue('docs/map.canvas')
  page.on('pageerror', error => console.log('reader error', error.message))
  const file = page.locator('.react-flow__node .md-link')
  await file.focus()
  await file.press('Enter')
  await page.getByRole('dialog').getByRole('button',{name:'閉じる'}).click()
  await expect(file).toBeFocused()
  await file.press('Enter')
  const viewer = page.getByRole('dialog', { name: 'docs/intro.md' })
  await expect(viewer.getByRole('heading')).toHaveText('Introduction')
  const jump = viewer.getByRole('button', {name:'Plan'})
  await jump.focus()
  const top = () => viewer.getByRole('article').evaluate(el => el.scrollTop)
  const previous = await top()
  expect(previous).toBeGreaterThan(0)
  await jump.press('Enter')
  const plan = page.getByRole('dialog', { name: 'docs/plan.md' })
  await expect(plan.getByRole('heading')).toHaveText('Project plan')
    .catch(async error => {
      console.log('reader state', await page.locator('dialog[open]').allInnerTexts())
      throw error
    })
  await expect(plan.getByRole('heading', { name: 'Project plan' })).toBeVisible()
  await page.getByRole('button', { name: '戻る', exact:true }).click()
  await expect(viewer.getByRole('heading')).toHaveText('Introduction')
  await expect(jump).toBeFocused()
  await expect.poll(top).toEqual(previous)
  await page.keyboard.press('Escape')
  await expect(file).toBeFocused()
  await page.getByTitle('ワークスペース', {exact:true}).click()
  await expect(page.getByLabel('編集するファイル').locator('option')).toHaveText(['docs/map.canvas','brain/map.canvas'])
  await page.locator('.layers').getByText('閉じる').click()
  await page.locator('.react-flow__node[data-id="read"]').click()
  await page.getByText('参照元のCanvas（1件）').click()
  await page.getByRole('button',{name:'brain/map.canvas / Reason'}).click()
  await expect(page.getByLabel('ファイル名',{exact:true})).toHaveValue('brain/map.canvas')
  await expect(page.locator('.react-flow__node.selected[data-id="read"]')).toBeVisible()
  await page.getByLabel('ビュー',{exact:true}).selectOption('文書')
  const details = page.getByLabel('ノード詳細')
  await page.evaluate(() => {
    localStorage.setItem('grovescope.snapshot.1234-test', JSON.stringify({
      name:'brain/map.canvas',
      doc:{nodes:[{id:'read',type:'text',text:'以前の判断',x:0,y:0,width:240,height:130}]}
    }))
  })
  await details.getByRole('button',{name:'ローカル保存履歴'}).click()
  await expect(details).toContainText('以前の判断')
  await page.getByRole('searchbox').fill('Reason')
  await details.getByText(/docs\/map.canvas · intro/).click()
  await expect(details).toContainText('docs/map.canvas · read')
  await expect(details).toContainText('同名 Canvas・同一 ID の保存なし')
  await expect(details).not.toContainText('以前の判断')
  await page.locator('.explorer').getByText('戻る',{exact:true}).click()
  await expect(details).toContainText('brain/map.canvas · read')
  await expect(details).toContainText('以前の判断')
  await expect(page.getByRole('searchbox')).toHaveValue('Reason')
  await page.locator('.explorer').getByText('進む',{exact:true}).click()
  await expect(details).toContainText('docs/map.canvas · read')
}
test('open a configured project from a folder', async ({ page }, info) => {
  const root = info.outputPath('project')
  for (const [path, body] of Object.entries(paths)) {
    mkdirSync(join(root, path.split('/')[0]), { recursive:true })
    writeFileSync(join(root, path), body)
  }
  await page.goto(app)
  await page.getByTitle('ワークスペース', {exact:true}).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByText('フォルダを開く', {exact:true}).click()
  await (await chooser).setFiles(root)
  await expect(page.getByLabel('編集するファイル')).toBeVisible()
  await page.locator('.layers').getByText('閉じる').click()
  await check(page)
})
test('GitHub project limits imports to configured folders and keeps the branch', async ({page}) => {
  const keys = Object.keys(paths)
  const api = 'https://api.github.com/repos/example/project'
  await page.route('https://api.github.com/**', async route => {
    const path = route.request().url().slice(api.length)
    const headers = { 'Access-Control-Allow-Origin':'*' }
    if (path === '/contents?ref=dev')
      return route.fulfill({headers, json:['.grovescope','docs','brain','examples'].map(name => ({name,type:'dir'}))})
    for (const folder of ['.grovescope','docs','brain']) {
      if (path !== '/contents/' + folder + '?ref=dev') continue
      return route.fulfill({headers, json: keys.filter(k=>k.startsWith(folder+'/')).map(k=>({
        name:k.split('/')[1],type:'file',size:paths[k].length,sha:String(keys.indexOf(k)).repeat(40),
      }))})
    }
    if (path.startsWith('/git/blobs/')) return route.fulfill({headers,body:paths[keys[Number(path.at(-1))]]})
    return route.abort()
  })
  await page.goto(app + '?github=' + encodeURIComponent('https://github.com/example/project/tree/dev'))
  await check(page)
  async function menu() {
    await page.getByTitle('ワークスペース',{exact:true}).click()
    await page.getByText('GitHubから開く',{exact:true}).click()
  }
  await menu()
  await page.getByText('お気に入りに追加').click()
  await page.goto(app)
  await menu()
  await page.getByRole('button',{name:'example/project/tree/dev',exact:true}).click()
  await expect(page.getByLabel('公開フォルダのURL')).toHaveValue('https://github.com/example/project/tree/dev')
  await page.getByRole('button',{name:/tree\/dev を削除/}).click()
  await page.reload()
  await menu()
  await expect(page.getByText('example/project/tree/dev',{exact:true})).toHaveCount(0)
})

test('select public folders without login and keep URL fallback after throttling', async ({page}) => {
  const paths: string[] = []
  await page.route('https://api.github.com/**', async route => {
    const url = new URL(route.request().url())
    paths.push(url.pathname + url.search)
    const headers = {'Access-Control-Allow-Origin':'*'}
    if (url.pathname.includes('limited')) return route.fulfill({status:429,headers})
    const json = url.pathname.startsWith('/users/') ? [{name:'project'}]
      : url.pathname.endsWith('/branches') ? [{name:'fix/one'}]
      : url.pathname.endsWith('/contents') ? [{name:'notes 1',type:'dir'},{name:'README',type:'file'}] : []
    await route.fulfill({headers,json})
  })
  await page.goto(app)
  await page.getByTitle('ワークスペース',{exact:true}).click()
  await page.getByText('GitHubから開く',{exact:true}).click()
  await page.getByText('所有者名から探す').click()
  const owner = page.getByLabel('ユーザー名または組織名')
  await owner.fill('example')
  expect(paths).toHaveLength(0)
  await owner.press('Enter')
  await page.getByLabel('公開リポジトリ',{exact:true}).selectOption('project')
  await page.getByLabel('ブランチ',{exact:true}).selectOption('fix/one')
  await page.getByLabel('子フォルダ',{exact:true}).selectOption('notes 1')
  await expect(page.getByText('子フォルダなし')).toBeVisible()
  await page.getByText('この場所を指定').click()
  const url = page.getByLabel('公開フォルダのURL')
  await expect(url).toHaveValue('https://github.com/example/project/tree/fix%2Fone/notes%201')
  expect(paths).toHaveLength(4)
  expect(paths.at(-1)).toBe('/repos/example/project/contents/notes%201?ref=fix%2Fone')
  await owner.fill('limited')
  await page.getByText('公開一覧を取得').click()
  await expect(page.getByText(/アクセス制限/)).toBeVisible()
  await expect(url).toBeEditable()
})

test('invalid manifest bytes cannot select a similarly named folder', async ({page}, info) => {
  const root = info.outputPath('project')
  mkdirSync(join(root, '.grovescope'), {recursive:true})
  mkdirSync(join(root, '�'))
  writeFileSync(join(root, '�', 'wrong.canvas'), '{}')
  writeFileSync(join(root, '.grovescope', 'workspace.json'),
    Buffer.concat([Buffer.from('{"version":1,"folders":["'), Buffer.from([255]), Buffer.from('"]}')]))
  await page.goto(app)
  await page.getByTitle('ワークスペース', {exact:true}).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByText('フォルダを開く', {exact:true}).click()
  await (await chooser).setFiles(root)
  await expect(page.locator('.layers [role=alert]')).toContainText('workspace.json を UTF-8')
  await expect(page.getByLabel('編集するファイル')).toHaveCount(0)
})

test('invalid bytes cannot redirect a Markdown link to a different document', async ({ page }, info) => {
  const root = info.outputPath('project')
  for (const [path, body] of Object.entries(paths)) {
    mkdirSync(join(root, path.split('/')[0]), { recursive:true })
    writeFileSync(join(root, path), body)
  }
  writeFileSync(join(root,'docs','plan.md'), Buffer.concat([
    Buffer.from('[wrong]('), Buffer.from([255]), Buffer.from('.md)')
  ]))
  writeFileSync(join(root,'docs','�.md'), '# Unrelated')
  await page.goto(app)
  await page.getByTitle('ワークスペース', {exact:true}).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByText('フォルダを開く', {exact:true}).click()
  await (await chooser).setFiles(root)
  await expect(page.getByLabel('編集するファイル')).toBeVisible()
  await page.locator('.layers').getByText('閉じる').click()
  await page.locator('.react-flow__node .md-link').click()
  const link = page.getByRole('button',{name:'Plan'})
  await link.press('Enter')
  const reader = page.getByRole('dialog',{name:'docs/plan.md'})
  await expect(reader).toContainText('UTF-8')
  await expect(reader.getByRole('button',{name:'wrong'})).toHaveCount(0)
  await reader.getByRole('button',{name:'戻る'}).click()
  await expect(link).toBeFocused()
})
