import { selectView } from './selectView'
import { openDemo } from './openDemo'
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
    await p.getByTitle('ファイル操作').click()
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
  const view = (s: string) => selectView(p,s)
  await p.locator('input[type=file]').setInputFiles('examples/grovescope.canvas')
  await expect(p.locator('footer')).toContainText('8 ノード')
  await view('WBS')
  await expect(p.locator('tbody tr').first()).toContainText('100%')
  await view('カンバン')
  await expect(p.getByText('待ち · ブラウザテスト')).toBeVisible()
  await p.getByLabel('ブラウザテスト 状態').selectOption('completed')
  await expect(p.locator('article').filter({ hasText: 'Pages で確認' })).toContainText('着手可')
  await view('ガント')
  await expect(p.locator('.g-plot .g-plan')).toHaveCount(5)
  await view('WBS')
  await expect(p.locator('tbody tr').nth(4)).toContainText('100%')
  const download = p.waitForEvent('download')
  await p.getByTitle('保存', { exact: true }).click()
  const path = await (await download).path()
  const data = JSON.parse(readFileSync(path, 'utf8'))
  expect(data.edges).toHaveLength(9)
  const previousName = await p.getByLabel('ファイル名', { exact: true }).inputValue()
  await p.reload()
  const notice = p.getByRole('region', { name: '復旧データ' })
  await expect(notice.getByRole('status')).toContainText(previousName)
  let confirmation = ''
  p.once('dialog', async dialog => {
    confirmation = dialog.message()
    await dialog.dismiss()
  })
  await notice.getByText('復旧データを破棄').click()
  expect(confirmation).toContain(previousName)
  await expect(notice).toBeVisible()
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
  await selectView(p,'アウトライン')
  await expect(p.locator('tbody tr').nth(1)).toContainText('1.1')
  await p.locator('tbody select').first().selectOption({ label: 'ログイン' })
  await expect(p.getByRole('alert')).toContainText('循環')
  await p.getByRole('button', {name:'エラーを閉じる'}).click()
  await selectView(p,'一覧')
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
    await openDemo(page)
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
    await view.selectOption('グラフ')
    await expect(page.locator('.react-flow__node:visible')).toHaveCount(6)
  })
}

test('arrange retains group membership and undo restores original frame', async ({ page: p }) => {
  await openDemo(p)
  async function snapshot() {
    await p.getByTitle('ファイル操作').click()
    await p.getByTitle('Raw JSON').click()
    const data = JSON.parse(await p.locator('dialog textarea').inputValue())
    await p.getByText('キャンセル').click()
    return data
  }
  const before = await snapshot()
  await p.getByTitle('配置・移動').click()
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

test('WBG shares progress and prerequisites without changing the file', async ({ page: p }) => {
  await openDemo(p)
  const json = async () => {
    await p.getByTitle('ファイル操作').click()
    await p.getByTitle('Raw JSON').click()
    const raw = await p.locator('dialog textarea').inputValue()
    await p.getByText('キャンセル').click()
    return raw
  }
  const before = await json()
  const toggle = p.getByRole('button', { name: '作業情報（WBG）', exact: true })
  await toggle.click()
  const work = (s: string) => p.locator('.react-flow__node .work-card').filter({ hasText: s })
  await expect(work('受信トレイ')).toContainText('待ち · 認証')
  await expect(work('メール受信')).toContainText('見積 8 h')
  await work('受信トレイ').click()
  await p.getByRole('button', { name: '→ 認証' }).click()
  await expect(p.locator('aside .work-card')).toContainText('着手可')
  await expect(p.locator('aside .work-card')).toContainText('Codex')
  await p.getByLabel('閉じる', { exact: true }).click()
  expect(await json()).toEqual(before)
  const view = p.getByLabel('ビュー', { exact: true })
  await view.selectOption('カンバン')
  await p.getByLabel('認証 状態').selectOption('completed')
  await view.selectOption('グラフ')
  await expect(work('メール受信')).toContainText('25%')
  await expect(work('受信トレイ')).toContainText('着手可')
  await toggle.click()
  await expect(p.locator('.work-card')).toHaveCount(0)
  await expect(p.locator('.body').filter({ hasText: 'OIDC' })).toHaveCount(1)
})

for (const width of [320, 390, 1280])
  test('views stay within the viewport at ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 800 })
    await openDemo(p)
    await p.getByRole('button', { name: '作業情報（WBG）', exact: true }).click()
    for (const v of [
      'グラフ',
      '文書',
      'カンバン',
      '要確認',
      'WBS',
      'ガント',
      '一覧',
      'アウトライン',
      '俯瞰',
    ]) {
      await selectView(p,v)
      expect(await p.locator('body').evaluate((e) => e.scrollWidth), v).toBeLessThanOrEqual(width)
      if (v !== 'グラフ')
        expect(
          await p.locator('.workspace').evaluate((e) => e.scrollWidth - e.clientWidth),
          v,
        ).toBeLessThanOrEqual(1)
      if (v === '文書') {
        await p.getByRole('button', { name: '連続表示' }).click()
        await expect(p.locator('.reader').getByText('認証', { exact: true })).toHaveCount(1)
      }
    }
    await p.getByRole('searchbox').fill('not-in-demo')
    await expect(p.getByText(/検索条件に一致/)).toBeVisible()
  })
test('context menu, grid and keyboard duplicate', async ({ page: p }) => {
  await openDemo(p)
  await p.getByTitle('表示設定').click()
  await p.getByText('グリッドに吸着', { exact: true }).click()
  await p.getByText('直交線', { exact: true }).click()
  await p.getByRole('dialog').getByText('完了').click()
  await p.locator('.body h2').filter({ hasText: '認証' }).click({ button: 'right' })
  await p.getByText('兄弟を追加', { exact: true }).filter({ visible: true }).click()
  await p.locator('#primary').fill('追加')
  await p.keyboard.press('Escape')
  await p.keyboard.press('Control+d')
  await expect(p.locator('footer')).toContainText('8 ノード')
})
test('range selects only the enclosed reference nodes', async ({ page: p }) => {
  await openDemo(p)
  const guide = p.locator('.react-flow__node[data-id="guide"]')
  await expect(guide).toBeVisible()
  await expect(p.locator('.react-flow__edge')).toHaveCount(5)
  // replace() schedules fitView after two animation frames. Wait for layout and hit testing.
  await p.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  }))
  await guide.hover({ trial: true })
  const a = (await guide.boundingBox())!,
    b = (await p.locator('.react-flow__node[data-id="server"]').boundingBox())!
  await p.keyboard.down('Shift')
  await p.mouse.move(a.x - 8, a.y - 10)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width + 12, b.y + b.height + 12, { steps: 9 })
  await p.mouse.up()
  await p.keyboard.up('Shift')
  await expect(p.locator('aside')).toContainText('2 件')
})
test('settings persist separately and dialog ignores canvas shortcuts', async ({ page: p }) => {
  await openDemo(p)
  await p.getByTitle('表示設定').click()
  await p.getByLabel('ダークモード').check()
  await p.getByLabel('コンパクト表示').check()
  await p.keyboard.press('Control+a')
  await p.keyboard.press('Delete')
  await p.keyboard.press('Escape')
  await expect(p.locator('footer')).toContainText('6 ノード')
  await p.reload()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(p.locator('html')).toHaveAttribute('data-density', 'dense')
  await openDemo(p)
  for (const view of [
    'グラフ',
    '文書',
    'アウトライン',
    'WBS',
    'カンバン',
    '一覧',
    'ガント',
    '俯瞰',
  ]) {
    await selectView(p,view)
    await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
  }
})
test('combined filters persist across views and tag changes undo', async ({ page: p }) => {
  await openDemo(p)
  const dialog = p.getByRole('dialog')
  const filters = p.getByTitle('絞り込みとタグ管理')
  await filters.click()
  await dialog.getByRole('combobox', { name: 'タグ', exact: true }).selectOption('security')
  await dialog.getByRole('combobox', { name: '担当者', exact: true }).selectOption('Codex')
  await dialog.getByText('完了', { exact: true }).filter({ visible: true }).first().click()
  await selectView(p,'WBS')
  await expect(p.locator('tbody tr')).toHaveCount(1)
  await p.getByLabel('ビュー', { exact: true }).selectOption('カンバン')
  await expect(p.locator('article')).toHaveCount(1)
  await filters.click()
  await dialog.getByText('タグ管理', { exact: true }).click()
  await dialog.getByLabel('変更するタグ').selectOption('security')
  await dialog.getByLabel('新しい名前').fill('renamed')
  await dialog.getByText('名前を変更').click()
  await p.keyboard.press('Escape')
  await p.getByLabel('ビュー', { exact: true }).selectOption('グラフ')
  await expect(p.getByText('#renamed')).toBeVisible()
  await p.getByTitle('元に戻す').click()
  await expect(p.getByText('#security')).toBeVisible()
})
test('trace work across trees, isolate it, then finish a shared prerequisite', async ({
  page: p,
}) => {
  await p.locator('input[type=file]').setInputFiles('examples/grovescope.canvas')
  await p.getByText('作業情報（WBG）', { exact: true }).click()
  const node = (id: string) => p.locator('.react-flow__node[data-id="' + id + '"]')
  await node('md').click()
  await expect(p.locator('aside .paths')).toContainText('影響先 · 2')
  await expect(p.locator('aside .paths')).toContainText('2段先')
  await p.getByText('依存関係だけ表示').click()
  await expect(p.locator('.react-flow__node:visible')).toHaveCount(3)
  await p.getByText('全体に戻す').click()
  await p.getByLabel('閉じる', { exact: true }).click()
  await p.getByText('着手可のみ').click()
  await expect(p.locator('.react-flow__node:visible')).toHaveCount(1)
  await expect(node('test')).toBeVisible()
  await p.getByText('解除', { exact: true }).click()
  const view = p.getByLabel('ビュー', { exact: true })
  await view.selectOption('カンバン')
  await p.getByLabel('ブラウザテスト 状態').selectOption('completed')
  await view.selectOption('グラフ')
  await p.getByText('着手可のみ').click()
  await expect(node('pages')).toBeVisible()
  await expect(node('test')).toBeHidden()
})

for (const width of [320, 390, 1280, 1363]) {
  test('primary controls remain reachable at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 936 })
    for (const control of [
      page.getByTitle('開く', { exact: true }),
      page.getByTitle('保存', { exact: true }),
      page.getByTitle('ファイル操作'),
      page.getByLabel('ビュー', { exact: true }),
      page.getByTitle('ブックマークを管理'),
    ]) await expect(control).toBeInViewport({ ratio: 0.99 })
    if (width <= 390) {
      const targets = page.locator('header > button:visible, nav > button:visible, .commands > button:visible')
      for (const button of await targets.all()) {
        const box = (await button.boundingBox())!
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
      }
    }
    const start = page.getByRole('textbox',{name:'最初のメモ',exact:true})
    await expect(start).toBeInViewport({ratio:0.99})
    const samples = page.getByRole('group',{name:'サンプル'})
    const toggle = page.locator('.welcome summary')
    await expect(samples).toBeHidden()
    await expect(toggle).toBeInViewport()
    await toggle.press('Enter')
    await expect(samples).toBeVisible()
    await expect(samples.getByRole('button')).toHaveCount(3)
    await toggle.press('Enter')
    await expect(samples).toBeHidden()
    expect(await start.evaluate(el => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })).toBe(true)
    const buttons = page.locator('header button:visible, .tools button:visible, nav button:visible')
    const count = await buttons.count()
    console.log('initial commands', width, count)
    expect(count).toBeLessThanOrEqual(16)
    await page.getByTitle('ファイル操作').click()
    await expect(page.getByTitle('Raw JSON')).toBeInViewport({ ratio: 0.99 })
  })
}
