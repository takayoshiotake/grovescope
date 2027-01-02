import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'

test('Enter opens a unique graph match only after composition', async ({ page }) => {
  await page.goto(pathToFileURL('dist/index.html').href)
  const nodes = ['needle alpha', 'needle beta'].map((text, i) => ({
    id: 'match' + i, type: 'text', text, x: i * 240, y: 0, width: 200, height: 100,
  }))
  await page.locator('input[type=file]').setInputFiles({
    name: 'search.canvas', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ nodes, edges: [] })),
  })
  const target = page.locator('.react-flow__node[data-id="match1"]')
  await expect(target).toBeVisible()
  const search = page.getByRole('searchbox', { name: '検索', exact: true })
  await search.fill('needle')
  await search.press('Enter')
  await expect(search).toBeFocused()
  await search.fill('beta')
  await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  await search.press('Control+Enter')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('beta')
  await search.press('Enter')
  await expect(target).toBeFocused()
  await expect(search).toHaveValue('')
})
