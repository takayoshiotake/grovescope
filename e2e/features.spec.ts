import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
test.beforeEach(async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('リリース点検を試す').click()
})
test('export a page and delete it without deleting cards', async ({ page: p }) => {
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
