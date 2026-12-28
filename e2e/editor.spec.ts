import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
const url = pathToFileURL('dist/index.html').href
test.beforeEach(async ({ page }) => {
  await page.goto(url)
})
for (const width of [1280, 320])
  test('edit, copy, delete, JSON and undo ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 820 })
    const click = (s: string) => p.getByText(s, { exact: true }).last().click()
    await p.locator('nav [title="テキスト"]').click()
    await click('拡大編集')
    await p.locator('dialog textarea').fill('# Example\n**bold**')
    await click('プレビュー')
    await expect(p.locator('article strong')).toHaveText('bold')
    await click('反映')
    await click('コピー')
    await p.getByTitle('貼り付け').click()
    await expect(p.locator('footer')).toContainText('2 ノード')
    await click('削除')
    await p.getByTitle('Raw JSON').click()
    const t = p.locator('dialog textarea')
    const d = JSON.parse(await t.inputValue())
    expect(d.nodes).toHaveLength(1)
    await t.fill('{')
    await click('反映')
    await expect(p.locator('dialog [role=alert]')).toBeVisible()
    d.nodes[0].text = 'changed'
    await t.fill(JSON.stringify(d))
    await click('反映')
    await p.getByTitle('元に戻す').click()
    await expect(p.locator('.body strong')).toHaveText('bold')
    expect(await p.locator('header').evaluate((e) => e.scrollWidth)).toBeLessThanOrEqual(width)
  })
test('real project: views, dependency, export, reload and recovery', async ({ page: p }) => {
  const view = (s: string) => p.getByLabel('ビュー', { exact: true }).selectOption({ label: s })
  await p.locator('input[type=file]').setInputFiles('examples/grovescope.canvas')
  await expect(p.locator('footer')).toContainText('8 ノード')
  await view('WBS')
  await expect(p.locator('tbody tr').first()).toContainText('100%')
  await view('カンバン')
  await expect(p.getByText('待ち · ブラウザテスト')).toBeVisible()
  await p.getByLabel('ブラウザテスト 状態').selectOption('completed')
  await expect(p.locator('article').filter({ hasText: 'Pages で確認' })).toContainText('着手可')
  await view('ガント')
  await expect(p.locator('.track div')).toHaveCount(5)
  await view('WBS')
  await expect(p.locator('tbody tr').nth(4)).toContainText('100%')
  const download = p.waitForEvent('download')
  await p.getByTitle('保存', { exact: true }).click()
  const path = await (await download).path()
  const data = JSON.parse(readFileSync(path, 'utf8'))
  expect(data.edges).toHaveLength(9)
  await p.reload()
  await p.getByText('前回を復旧').click()
  await expect(p.locator('footer')).toContainText('8 ノード')
  await p.reload()
  await p.locator('input[type=file]').setInputFiles(path)
  await view('カンバン')
  await expect(p.getByLabel('ブラウザテスト 状態')).toHaveValue('completed')
})
test('add child, search tags, validate outline and switch views', async ({ page: p }) => {
  await p.locator('nav [title="テキスト"]').click()
  await p.locator('#primary').fill('認証')
  await p.getByText('＋ 子を追加').click()
  await p.locator('#primary').fill('ログイン')
  await p.getByLabel('タグ（カンマ区切り）').fill('security, client')
  await p.getByLabel('タグ（カンマ区切り）').press('Enter')
  await p.getByLabel('作業として管理').check()
  await p.getByLabel('ビュー', { exact: true }).selectOption('アウトライン')
  await expect(p.locator('tbody tr').nth(1)).toContainText('1.1')
  await p.locator('tbody select').first().selectOption({ label: 'ログイン' })
  await expect(p.getByRole('alert')).toContainText('循環')
  await p.getByRole('alert').click()
  await p.getByLabel('ビュー', { exact: true }).selectOption('一覧')
  await p.getByRole('searchbox').fill('security')
  await expect(p.locator('tbody tr')).toHaveCount(1)
  await p.getByLabel('ビュー', { exact: true }).selectOption('文書')
  await expect(p.locator('.reader')).toContainText('ログイン')
  await p.getByRole('searchbox').fill('')
  await p.getByLabel('ビュー', { exact: true }).selectOption('俯瞰')
  await expect(p.locator('.forests article')).toHaveCount(1)
})

for (const width of [1280, 390]) {
  test('kanban columns do not overlap or expose the map at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(url)
    await page.getByText('サンプルを開く').click()
    await expect(page.locator('.react-flow__node').first()).toBeVisible()
    const view = page.getByLabel('ビュー', { exact: true })
    await view.selectOption('カンバン')
    const lanes = page.locator('.lanes section')
    await expect(lanes).toHaveCount(3)
    const boxes = await lanes.evaluateAll((elements) =>
      elements.map((el) => el.getBoundingClientRect().toJSON()),
    )
    for (const [index, box] of boxes.entries()) {
      expect(box.left).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(width)
      if (index) {
        const previous = boxes[index - 1]
        expect(width > 800 ? box.left >= previous.right : box.top >= previous.bottom).toBe(true)
      }
    }
    await expect(page.locator('.react-flow__node:visible')).toHaveCount(0)
    await view.selectOption('マップ')
    await expect(page.locator('.react-flow__node:visible')).toHaveCount(6)
  })
}

test('arrange retains group membership and undo restores original frame', async ({ page: p }) => {
  await p.getByText('サンプルを開く').click()
  async function snapshot() {
    await p.getByTitle('Raw JSON').click()
    const data = JSON.parse(await p.locator('dialog textarea').inputValue())
    await p.getByText('キャンセル').click()
    return data
  }
  const before = await snapshot()
  await p.getByText('整列', { exact: true }).click()
  const after = await snapshot()
  const frame = after.nodes.find((n) => n.id === 'area')
  expect(
    after.nodes
      .filter(
        (n) =>
          n.id !== frame.id &&
          n.x >= frame.x &&
          n.y >= frame.y &&
          n.x + n.width <= frame.x + frame.width &&
          n.y + n.height <= frame.y + frame.height,
      )
      .map((n) => n.id),
  ).toEqual(['mail', 'login', 'imap'])
  expect(after.edges).toEqual(before.edges)
  await p.getByTitle('元に戻す').click()
  expect(await snapshot()).toEqual(before)
})
