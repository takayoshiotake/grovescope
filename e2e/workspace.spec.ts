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
    { id:'origin', type:'text', text:'Reason', x:0, y:0, width:240, height:130,
      grovescope:{links:[{file:'docs/map.canvas',node:'read'}]} },
  ], edges:[] }),
  'brain/intro.md': '# Other document',
  'examples/sample.canvas': '{}',
}
async function check(page: Page) {
  await expect(page.getByLabel('ファイル名', {exact:true})).toHaveValue('docs/map.canvas')
  page.on('pageerror', error => console.log('reader error', error.message))
  const file = page.locator('.react-flow__node .md-link')
  await file.click()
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
  await page.getByTitle('ワークスペース', {exact:true}).click()
  await expect(page.getByLabel('編集するファイル').locator('option')).toHaveText(['docs/map.canvas','brain/map.canvas'])
  await page.locator('.layers').getByText('閉じる').click()
  await page.locator('.react-flow__node[data-id="read"]').click()
  await page.getByText('参照元のCanvas（1件）').click()
  await page.getByRole('button',{name:'brain/map.canvas / Reason'}).click()
  await expect(page.getByLabel('ファイル名',{exact:true})).toHaveValue('brain/map.canvas')
  await expect(page.locator('.react-flow__node.selected[data-id="origin"]')).toBeVisible()
  await page.getByLabel('ビュー',{exact:true}).selectOption('文書')
  const details = page.getByLabel('ノード詳細')
  await details.getByText(/docs\/map.canvas · intro/).click()
  await expect(details).toContainText('docs/map.canvas · read')
  await page.locator('.explorer').getByText('戻る',{exact:true}).click()
  await expect(details).toContainText('brain/map.canvas · origin')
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
