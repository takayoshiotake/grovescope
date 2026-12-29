import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

test('release history opens as fifteen trees and a feature inventory', async ({ page }) => {
  const path = 'dist/grovescope-history.canvas'
  expect(readFileSync(path)).toEqual(readFileSync('public/grovescope-history.canvas'))
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('input[type=file]').setInputFiles(path)
  await expect(page.locator('.react-flow__node')).toHaveCount(62)
  await expect(page.locator('.compact .indicator i').first()).toBeVisible()
  const view = page.getByLabel('ビュー', { exact: true })
  await view.selectOption('俯瞰')
  await expect(page.locator('.forests article')).toHaveCount(15)
  await expect(page.locator('.forests')).not.toContainText('%')
  for (const v of ['1.0.0', '1.0.1', '1.1.0', '1.2.0', '1.3.0', '1.4.0', '1.4.1', '1.4.2', '1.5.0'])
    await expect(
      page
        .locator('.forests article')
        .getByText('v' + v)
        .first(),
    ).toBeVisible()
  await view.selectOption('一覧')
  await expect(page.getByText('impact コマンド').filter({ visible: true }).first()).toBeVisible()
})

test('offline map and local revisions', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByText('開発マップを開く').click()
  await expect(p.locator('.indicator[title="構想中"] i').first()).toBeVisible()
  await p.getByTitle('ローカル保存履歴').click()
  await p.getByText('新しい版を保存').click()
  await p.getByText('新しい版を保存').click()
  await expect(p.getByText('この版を開く')).toHaveCount(2)
  await p.getByText('この版を開く').first().click()
  await expect(p.locator('.react-flow__node')).toHaveCount(62)
})
