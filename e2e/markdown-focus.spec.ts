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

test('Escape and cancel protect an uncommitted draft without prompting on unchanged text', async ({page}) => {
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('nav [title="テキスト"]').click()
  const open = page.getByText('拡大編集',{exact:true}).last()
  await open.click()
  const dialog = page.locator('dialog[open]')
  const source = dialog.locator('textarea')
  const original = await source.inputValue()
  const prompts:string[] = []
  page.on('dialog', async d => {
    prompts.push(d.message())
    if (prompts.length === 2) await d.accept()
    else await d.dismiss()
  })
  await source.fill('編集中の内容')
  await source.press('Escape')
  await expect(source).toHaveValue('編集中の内容')
  await dialog.getByRole('button',{name:'キャンセル'}).click()
  await expect(dialog).toHaveCount(0)
  await open.click()
  await expect(source).toHaveValue(original)
  await source.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect(prompts).toEqual(Array(2).fill('反映していない変更を破棄しますか？'))
})
