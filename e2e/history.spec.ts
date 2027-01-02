import { selectView } from './selectView'
import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

test('published examples match their source files', () => {
  for (const file of ['gantt-plan.canvas', 'release-check.canvas']) {
    expect(readFileSync('dist/' + file)).toEqual(readFileSync('examples/' + file))
  }
})

const sourceMap = readFileSync('docs/grovescope-history.canvas')
const nodeCount = JSON.parse(sourceMap.toString('utf8')).nodes.length

test('release history opens as 32 trees and a feature inventory', async ({ page }) => {
  const path = 'dist/grovescope-history.canvas'
  expect(readFileSync(path)).toEqual(sourceMap)
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('input[type=file]').setInputFiles(path)
  await expect(page.locator('.react-flow__node')).toHaveCount(nodeCount)
  await expect(page.locator('.compact .indicator i').first()).toBeVisible()
  const view = page.getByLabel('ビュー', { exact: true })
  await view.selectOption('俯瞰')
  await expect(page.locator('.forests article')).toHaveCount(32)
  await expect(page.locator('.forests')).not.toContainText('%')
  for (const v of ['1.0.0', '1.0.1', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.4.1', '1.4.2', '1.5.0'])
    await expect(
      page
        .locator('.forests article')
        .getByText('v' + v)
        .first(),
    ).toBeVisible()
  await selectView(page,'一覧')
  await expect(page.getByText('impact コマンド').filter({ visible: true }).first()).toBeVisible()
})

test('offline map and local revisions', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await expect(p.getByRole('button', { name: /サンプル/ })).toHaveCount(0)
  await p.getByText('サンプルで試す').click()
  await p.getByText('開発マップを開く').click()
  await expect(p.locator('.indicator[title="構想中"] i').first()).toBeVisible()
  await p.getByTitle('ファイル操作').click()
  await p.getByTitle('ローカル保存履歴').click()
  await p.getByText('新しい版を保存').click()
  await p.getByText('新しい版を保存').click()
  await expect(p.getByText('この版を開く')).toHaveCount(2)
  await p.getByText('この版を開く').first().click()
  await expect(p.locator('.react-flow__node')).toHaveCount(nodeCount)
})

test('release sequence uses references without task dependencies', () => {
  const { nodes, edges } = JSON.parse(readFileSync('dist/grovescope-history.canvas', 'utf8'))
  let id = 'v2.4.0'
  for (let v = 5; v <= 17; v++) {
    const edge = edges.find(
      (e: { fromNode: string; label: string }) =>
        e.fromNode === id && ['次版', '次版予定'].includes(e.label),
    )
    expect(edge.grovescope.type).toBe('references')
    id = edge.toNode
    const node = nodes.find((n: { id: string }) => n.id === id)
    expect(node.grovescope.tags).toContain('v2.' + v + (edge.label === '次版' ? '.0' : ''))
    expect(node.grovescope.task).toBeUndefined()
  }
})
test('release check joins two independent checks', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('サンプルで試す').click()
  await p.getByText('リリース点検を試す').click()
  await expect(p.locator('.wbg-switch')).toHaveAttribute('aria-pressed', 'true')
  const view = p.getByLabel('ビュー', { exact: true })
  for (const task of ['02 変更履歴を照合', '03 動作を確認']) {
    await expect(p.locator('[data-id="gate"] .work-card')).toHaveAttribute('data-status', '待ち')
    await view.selectOption('カンバン')
    await p.getByLabel(task + ' 状態').selectOption('completed')
    await view.selectOption('グラフ')
  }
  await expect(p.locator('[data-id="gate"] .work-card')).toHaveAttribute('data-status', '着手可')
})

test('check off parallel tasks in WBG and reopen a prerequisite', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('サンプルで試す').click()
  await p.getByText('リリース点検を試す').click()
  const check = (id: string) => p.locator('[data-id="' + id + '"] .task-check')
  await expect(p.locator('.task-check')).toHaveCount(6)
  await expect(check('scope')).toBeChecked()
  await expect(check('gate')).toBeDisabled()
  await check('docs').check()
  await expect(check('gate')).toBeDisabled()
  await check('check').check()
  await expect(check('gate')).toBeEnabled()
  await expect(p.locator('[data-id="gate"] .work-card')).toHaveAttribute('data-status', '着手可')
  await check('docs').uncheck()
  await expect(check('gate')).toBeDisabled()
  await p.getByTitle('元に戻す', { exact: true }).click()
  await expect(check('gate')).toBeEnabled()
  await p.getByLabel('ビュー', { exact: true }).selectOption('カンバン')
  await expect(p.getByLabel('02 変更履歴を照合 状態')).toHaveValue('completed')
})

test('record a failure and retry on the graph, then reopen both attempts from Canvas', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('サンプルで試す').click()
  await p.getByText('リリース点検を試す').click()
  await p.locator('[data-id="check"] .task-check').check()
  await p.locator('[data-id="docs"]').click()
  const open = p.getByRole('button', { name: /実施結果を記録/ })
  const dialog = p.getByRole('dialog', { name: '実施結果' })
  for (const result of ['ng', 'ok']) {
    await open.click()
    await dialog.getByLabel('判定').selectOption(result)
    await dialog.getByLabel('実施メモ').fill('確認 ' + result)
    await dialog.getByText('結果を追加').click()
    await expect(p.locator('[data-id="gate"] .task-check')).toBeEnabled({
      enabled: result === 'ok',
    })
  }
  await open.click()
  await expect(dialog.locator('article')).toHaveCount(2)
  await expect(dialog.getByText(/CSV/i)).toHaveCount(0)
  await dialog.getByText('閉じる').click()
  await p.getByTitle('ファイル操作').click()
  await expect(p.getByRole('button',{name:/CSV/i})).toHaveCount(0)
  await p.keyboard.press('Escape')
  const download = p.waitForEvent('download')
  await p.getByTitle('保存',{exact:true}).click()
  const saved = await download
  expect(saved.suggestedFilename()).toMatch(/\.canvas$/)
  await expect(p.locator('footer')).toContainText('ダウンロードを開始しました')
  await p.reload()
  await p.locator('input[type=file]').setInputFiles({
    name:'retry.canvas',mimeType:'application/json',buffer:readFileSync(await saved.path())
  })
  await p.locator('[data-id="docs"]').click()
  await open.click()
  await expect(dialog.locator('article')).toHaveCount(2)
  await expect(dialog.locator('article').first()).toContainText('確認 ok')
  await expect(dialog.locator('article').last()).toContainText('確認 ng')
})

test('download a fresh run and keep the source open', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('サンプルで試す').click()
  await p.getByText('リリース点検を試す').click()
  await p.getByTitle('ファイル操作').click()
  await p.getByTitle('実施用コピーを作成').click()
  const dialog = p.getByRole('dialog', { name: '実施用コピー' })
  const filename = dialog.getByLabel('コピーのファイル名')
  await filename.fill('release-check.canvas')
  await dialog.getByText('コピーをダウンロード').click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await filename.fill('next')
  const pending = p.waitForEvent('download')
  await dialog.getByText('コピーをダウンロード').click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('next.canvas')
  const data = JSON.parse(readFileSync(await file.path(), 'utf8'))
  expect(data.nodes[0].grovescope.task.status).toBe('todo')
  await expect(p.locator('[data-id="scope"] .task-check')).toBeChecked()
})

test('find waiting work and navigate to its prerequisite', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('サンプルで試す').click()
  await p.getByText('リリース点検を試す').click()
  const view = p.getByLabel('ビュー', { exact: true })
  await view.selectOption('要確認')
  await p.getByRole('button', { name: '依存待ち 3' }).click()
  await expect(p.locator('.issues article')).toHaveCount(3)
  await p
    .locator('.issues article')
    .filter({ hasText: '04 公開可否を判定' })
    .getByRole('button', { name: '02 変更履歴を照合' })
    .click()
  await expect(view).toHaveValue('グラフ')
  await expect(p.locator('[data-id="docs"]')).toHaveClass(/selected/)
})

test('review an early start and follow a downstream task', async ({ page: p }) => {
  const data = JSON.parse(readFileSync('dist/release-check.canvas', 'utf8'))
  data.nodes[1].grovescope.task.end = '2030-01-06'
  data.nodes[3].grovescope.task.start = '2030-01-04'
  await p.goto(pathToFileURL('dist/index.html').href)
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'plan.canvas',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    })
  const view = p.getByLabel('ビュー', { exact: true })
  await view.selectOption('要確認')
  await p.getByRole('button', { name: '予定の重複 1' }).click()
  await expect(p.locator('.schedule-conflicts')).toContainText('2 日早く')
  await p.getByText('後続への影響を確認').click()
  await p.getByRole('button', { name: /2 段先 · 06/ }).click()
  await expect(p.locator('[data-id="record"]')).toHaveClass(/selected/)
})
