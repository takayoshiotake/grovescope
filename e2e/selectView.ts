import type { Page } from '@playwright/test'

export async function selectView(page: Page, mode: string) {
  const view = page.getByLabel('ビュー', { exact: true })
  if (['アウトライン','WBS','一覧'].includes(mode)) {
    await view.selectOption('テーブル')
    await page.getByLabel('表の形式').selectOption(mode)
  } else await view.selectOption(mode)
}
