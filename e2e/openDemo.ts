import { expect, type Page } from '@playwright/test'
import { demo } from '../src/demo'

export async function openDemo(page: Page) {
  await page.locator('input[type=file]').setInputFiles({
    name: 'Demo.canvas',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(demo)),
  })
  await expect(page.locator('footer')).toContainText('6 ノード')
}
