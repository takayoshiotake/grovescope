import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'

test('return from preview with original selection, undo and offline editing intact', async ({page,context}) => {
  await context.setOffline(true)
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('nav [title="テキスト"]').click()
  await page.getByText('拡大編集',{exact:true}).last().click()
  const dialog = page.locator('dialog[open]')
  const source = dialog.locator('textarea')
  const text = '## 判断  \n\n変更前\n\n末尾  '
  await source.fill(text)
  for (const mode of ['編集','分割']) {
    await source.evaluate(el => el.setSelectionRange(9,12))
    await dialog.getByRole('button',{name:'プレビュー',exact:true}).click()
    await dialog.getByRole('button',{name:mode,exact:true}).press('Enter')
    await expect(source).toBeFocused()
    expect(await source.evaluate(el => el.value.slice(el.selectionStart,el.selectionEnd))).toBe('変更前')
    await page.keyboard.insertText('変更後')
    await expect(source).toHaveValue(text.replace('変更前','変更後'))
    await page.keyboard.press('Control+z')
    await expect(source).toHaveValue(text)
  }
})
