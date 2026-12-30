import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
test.beforeEach(async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('リリース点検を試す').click()
})
test('export a page and delete it without deleting cards', async ({ page: p }) => {
  await p.getByTitle('ファイル操作').click()
  await p.getByTitle('ページと出力').click()
  const d = p.getByRole('dialog')
  await d.getByText('ページ追加').click()
  await d.getByLabel('用紙').selectOption('A4')
  await d.getByText('ページを適用').click()
  for (const type of ['SVG', 'PNG']) {
    const download = p.waitForEvent('download')
    await d.getByText(type, { exact: true }).click()
    expect((await download).suggestedFilename()).toContain(type.toLowerCase())
  }
  await d.getByText('削除', { exact: true }).click()
  await p.keyboard.press('Escape')
  await expect(p.locator('.react-flow__node')).toHaveCount(7)
})
test('highlight dependencies and clear', async ({ page: p }) => {
  await p.locator('[data-id="gate"]').click()
  await p.getByLabel('関係を強調').selectOption('depends_on')
  await expect(p.locator('.react-flow__node.neighbor')).toHaveCount(4)
  await p.getByLabel('関係を強調').selectOption('')
  await expect(p.locator('.react-flow__node.neighbor')).toHaveCount(0)
})
test('show one hop and return to all nodes', async ({ page: p }) => {
  await p.locator('[data-id="gate"]').click()
  await p.getByLabel('展開深度').selectOption('1')
  await expect(p.locator('.react-flow__node:visible')).toHaveCount(4)
  await p.getByText('全体に戻る').click()
  await expect(p.locator('.react-flow__node:visible')).toHaveCount(7)
})
test('return to saved release gate', async ({ page: p }) => {
  await p.locator('[data-id="gate"]').click()
  await p.getByLabel('展開深度').selectOption('1')
  await p.getByRole('button', { name: 'ブックマーク', exact: true }).click()
  await p.getByLabel('ブックマーク名').fill('判定周辺')
  await p.getByText('ブックマークを保存').click()
  await p.getByText('全体に戻る').click()
  await p.getByTitle('ブックマークを管理').click()
  await p.getByText('判定周辺').click()
  await expect(p.locator('.react-flow__node:visible')).toHaveCount(4)
})

test('bookmarks restore the view and only include search on request', async ({ page }) => {
  const view = page.getByLabel('ビュー', { exact: true })
  const query = page.getByRole('searchbox', { name: '検索' })
  const open = page.getByTitle('ブックマークを管理')
  await expect(view.locator('optgroup[label="表"] option')).toHaveText(['アウトライン', 'WBS', '一覧'])
  for (const save of [true, false]) {
    const name = save ? '検索あり' : '検索なし'
    await view.selectOption('WBS')
    await query.fill('変更履歴')
    await open.click()
    await page.getByLabel('ブックマーク名').fill(name)
    const include = page.getByLabel(/検索語・絞り込み/)
    await expect(include).not.toBeChecked()
    if (save) await include.check()
    await page.getByText('ブックマークを保存').click()
    await query.clear()
    await view.selectOption('文書')
    await open.click()
    await page.getByRole('button', { name, exact: true }).click()
    await expect(view).toHaveValue('WBS')
    await expect(query).toHaveValue(save ? '変更履歴' : '')
  }
  const download = page.waitForEvent('download')
  await page.getByTitle('保存', { exact: true }).click()
  const path = await (await download).path()
  const bookmarks = JSON.parse(readFileSync(path, 'utf8')).grovescope.views
  expect(bookmarks.at(-2).viewContext.search.query).toBe('変更履歴')
  expect(bookmarks.at(-1).viewContext).not.toHaveProperty('search')
  await page.reload()
  await page.locator('input[type=file]').setInputFiles({
    name: 'bookmarks.canvas', mimeType: 'application/json', buffer: readFileSync(path),
  })
  await open.click()
  await page.getByRole('button', { name: '検索あり', exact: true }).click()
  await expect(view).toHaveValue('WBS')
  await expect(query).toHaveValue('変更履歴')
})

test('secondary commands close with Escape and restore keyboard focus', async ({ page }) => {
  const files = page.getByTitle('ファイル操作')
  await expect(page.getByTitle('Raw JSON')).toBeHidden()
  await files.press('Enter')
  await expect(page.getByTitle('Raw JSON')).toBeVisible()
  await files.press('Tab')
  await expect(page.getByTitle('新規', { exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(files).toBeFocused()
  await expect(page.getByTitle('Raw JSON')).toBeHidden()
  await page.getByTitle('配置・移動').click()
  await expect(page.getByTitle('表示履歴を戻る')).toBeVisible()
  await page.getByRole('searchbox').click()
  await expect(page.getByTitle('表示履歴を戻る')).toBeHidden()
})

test('file commands follow their trigger when the viewport shrinks', async ({ page }) => {
  await page.setViewportSize({ width: 1363, height: 936 })
  await page.getByTitle('ファイル操作').click()
  await page.setViewportSize({ width: 320, height: 480 })
  const raw = page.getByTitle('Raw JSON')
  await expect(raw).toBeInViewport({ ratio: 0.99 })
  await raw.click()
  await expect(page.locator('dialog textarea')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByTitle('ファイル操作')).toBeFocused()
})
