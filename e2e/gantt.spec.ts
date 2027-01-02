import { test, expect, type Page, type Locator } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

async function sample(p: Page) {
  await p.setViewportSize({ width: 1280, height: 960 })
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('サンプルで試す').click()
  await p.getByText('ガントを試す').click()
  await expect(p.locator('.g-plan')).toHaveCount(6)
}
async function download(p: Page, button: Locator) {
  const pending = p.waitForEvent('download')
  await button.click()
  return readFileSync(await (await pending).path())
}
async function saved(p: Page) {
  return JSON.parse((await download(p, p.getByTitle('保存', { exact: true }))).toString())
}
async function drag(p: Page, handle: Locator, days: number, rows = 0) {
  await handle.scrollIntoViewIfNeeded()
  const plot = (await p.locator('.g-plot').boundingBox())!
  const box = (await handle.boundingBox())!
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + (plot.width * days) / 21, y + rows * 54, { steps: 6 })
  await p.mouse.up()
}
test('move, resize, schedule, undo and link without moving graph nodes', async ({ page: p }) => {
  await sample(p)
  const bar = p.locator('[data-row=bars]')
  await drag(p, bar.locator('[data-mode=move]'), 2)
  let d = await saved(p)
  expect(d.nodes[2].grovescope.task.start).toBe('2027-01-08')
  expect(d.nodes[2].x).toBe(750)
  expect(d.nodes[5].grovescope.task.start).toBe('2027-01-09')
  await p.keyboard.press('Control+z')
  await drag(p, bar.locator('[data-mode=end]'), 1)
  d = await saved(p)
  expect(d.nodes[2].grovescope.task.end).toBe('2027-01-10')
  await drag(p, p.locator('[data-row=review] rect').first(), 2)
  await expect(p.locator('[data-row=review] .g-plan')).toBeVisible()
  await drag(p, bar.locator('[data-mode=link]'), 2, 4)
  await expect(p.locator('.g-dependency')).toHaveCount(9)
  await drag(p, bar.locator('[data-mode=link]'), 0, -1)
  await expect(p.locator('.gantt [role=alert]')).toContainText('循環')
  d = await saved(p)
  expect(d.edges.at(-1)).toMatchObject({
    fromNode: 'guide',
    toNode: 'bars',
    grovescope: { type: 'depends_on' },
  })
})
test('change scale, fold summaries and export the displayed schedule', async ({ page: p }) => {
  await sample(p)
  await p.getByText('全折りたたみ').click()
  await expect(p.locator('.g-entry')).toHaveCount(2)
  await p.getByText('全展開').click()
  await p.getByLabel('ガントの並び順').selectOption('担当者')
  await expect(p.locator('.g-entry')).toHaveCount(7)
  for (const label of ['週', '月', '四半期', '年', '全体']) {
    await p.getByRole('button', { name: label, exact: true }).click()
    await expect(p.locator('.g-axis text').first()).toBeVisible()
  }
  await p.getByLabel('進捗線', { exact: true }).check()
  await expect(p.locator('.g-progress')).toHaveCount(1)
  const svg = await download(p, p.getByRole('button', { name: 'SVG', exact: true }))
  expect(svg.toString()).toContain('結合試験')
  expect(svg.toString()).toContain('g-dependency')
  const png = await download(p, p.getByRole('button', { name: 'PNG', exact: true }))
  expect(png.slice(1, 4).toString()).toBe('PNG')
})
test('add a milestone from a blank document and edit its details', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByLabel('ビュー', { exact: true }).selectOption('ガント')
  await p.getByText('＋ 作業', { exact: true }).click()
  const dialog = p.getByRole('dialog', { name: '作業の編集' })
  await dialog.getByLabel('作業名', { exact: true }).fill('公開判定')
  await dialog.getByLabel('節目として表示').check()
  await dialog.getByLabel('予定開始').fill('2028-02-29')
  await dialog.getByText('予定を反映').click()
  await expect(p.locator('.g-plan path')).toBeVisible()
  await p.locator('.g-name').click()
  await expect(dialog.getByLabel('予定終了')).toHaveValue('2028-02-29')
  await dialog.getByLabel('担当者').fill('佐藤')
  await dialog.getByText('予定を反映').click()
  await expect(p.locator('.g-name')).toContainText('佐藤')
})
test('align an overlap on request, keep downstream dates and save extra days off', async ({
  page: p,
}) => {
  await sample(p)
  await p.getByRole('button', { name: '結合試験 を編集' }).click()
  const d = p.getByRole('dialog', { name: '作業の編集' })
  await expect(d.getByRole('status')).toContainText('1 日早く')
  await d.getByText(/期間を保って/).click()
  await expect(d.getByLabel('予定開始')).toHaveValue('2027-01-10')
  await expect(d.getByLabel('予定終了')).toHaveValue('2027-01-13')
  await d.getByText('予定を反映').click()
  await p.getByRole('button', { name: '休日', exact: true }).click()
  const h = p.getByRole('dialog', { name: '休日の設定' })
  await h.getByLabel('追加する休日').fill('2027-01-11')
  await h.getByText('追加', { exact: true }).click()
  await h.getByLabel('追加する稼働日').fill('2027-01-10')
  await h.getByText('稼働日に追加').click()
  await h.getByText('休日を反映').click()
  await p.getByRole('button', { name: '結合試験 を編集' }).click()
  await expect(d).toContainText('暦日 4 日 · 稼働日 3 日')
  await p.keyboard.press('Escape')
  const data = await saved(p)
  expect(data.grovescope.workingDates).toEqual(['2027-01-10'])
  expect(data.grovescope.holidays).toEqual(['2027-01-11'])
  expect(data.nodes[7].grovescope.task.start).toBe('2027-01-14')
  expect(data.nodes[5].grovescope.task.end).toBe('2027-01-13')
})
test('print preview includes repeated headings and all rows in landscape pages', async ({
  page: p,
}) => {
  const data = JSON.parse(readFileSync('examples/gantt-plan.canvas', 'utf8'))
  data.nodes.push(...data.nodes.map((n: { id: string }) => ({ ...n, id: n.id + '-2' })))
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.locator('input[type=file]').setInputFiles({
    name: 'plan.canvas',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await p.getByLabel('ビュー', { exact: true }).selectOption('ガント')
  // Headless Chromium closes the native print dialog immediately. Inspect its input.
  await p.evaluate(() => {
    const observer = new MutationObserver(() => {
      const win = document.querySelector('iframe')?.contentWindow
      if (!win) return
      observer.disconnect()
      win.print = () => {
        document.body.dataset.printPages = JSON.stringify(
          Array.from(win.document.images, (img) => {
            const svg = new DOMParser().parseFromString(
              decodeURIComponent(img.src.split(',')[1]),
              'image/svg+xml',
            )
            return {
              decoded: img.naturalWidth > 0,
              axis: !!svg.querySelector('.g-axis'),
              rows: svg.querySelectorAll('svg > text').length,
            }
          }),
        )
        win.dispatchEvent(new Event('afterprint'))
      }
    })
    observer.observe(document.body, { childList: true })
  })
  await p.getByText('印刷 / PDF').click()
  await expect(p.locator('body')).toHaveAttribute('data-print-pages', /decoded/)
  const pages = JSON.parse((await p.locator('body').getAttribute('data-print-pages'))!)
  expect(pages).toHaveLength(2)
  for (const page of pages) expect(page).toMatchObject({ decoded: true, axis: true })
  expect(pages[0].rows - pages[1].rows).toBe(16)
  await expect(p.locator('iframe')).toHaveCount(0)
})
