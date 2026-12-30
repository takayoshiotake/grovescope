import { openDemo } from './openDemo'
import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'

test('dark inspector uses the theme surface at phone width', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto(pathToFileURL('dist/index.html').href)
  await openDemo(p)
  await p.getByTitle('表示設定').click()
  await p.getByLabel('ダークモード').check()
  await p.keyboard.press('Escape')
  await p.getByRole('button', { name: '作業情報（WBG）', exact: true }).click()
  await p.locator('.react-flow__node[data-id="imap"]').click()
  const panel = p.locator('aside .work-card')
  await expect(panel).toBeVisible()
  const contrast = await panel.evaluate((el) => {
    const s = getComputedStyle(el)
    function luminance(rgb: string) {
      const [r, g, b] = rgb
        .match(/\d+/g)!
        .map((n) => Number(n) / 255)
        .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const fg = luminance(s.color),
      bg = luminance(s.backgroundColor)
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
  })
  expect(contrast).toBeGreaterThanOrEqual(4.5)
})
