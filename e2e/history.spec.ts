import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

test('release history opens as nine trees and a feature inventory', async ({ page }) => {
  const path = 'dist/grovescope-history.canvas'
  expect(readFileSync(path)).toEqual(readFileSync('public/grovescope-history.canvas'))
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('input[type=file]').setInputFiles(path)
  await expect(page.locator('.react-flow__node')).toHaveCount(38)
  const view = page.getByLabel('ビュー', { exact: true })
  await view.selectOption('俯瞰')
  for (const v of ['1.0.0','1.0.1','1.1.0','1.2.0','1.3.0','1.4.0','1.4.1','1.4.2','1.5.0'])
    await expect(page.locator('.forests article').getByText('v' + v).first()).toBeVisible()
  await view.selectOption('一覧')
  await expect(page.getByText('impact コマンド').filter({ visible: true }).first()).toBeVisible()
})
