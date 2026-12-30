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
