import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

test('CSV preview, cancel, apply and undo all changes', async ({page}) => {
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.getByText('リリース点検を試す').click()
  const dialog = page.getByRole('dialog',{name:'作業 CSV'})
  async function open() {
    await page.getByTitle('ファイル操作').click()
    await page.getByRole('button',{name:'作業 CSV',exact:true}).click()
  }
  async function download() {
    const pending = page.waitForEvent('download')
    await dialog.getByText('CSV を保存').click()
    return readFileSync(await (await pending).path(),'utf8')
  }
  await open()
  const source = await download()
  const updated = source.replace(/,"([^"]*)","([^"]*)","([^"]*)"\r\n/g, (line,owner,start,end) => owner === 'assignee' ? line : ',"CSV tester","'+start+'","'+end+'"\r\n')
  expect(updated).not.toEqual(source)
  async function upload(text:string) {
    await dialog.locator('input').setInputFiles({name:'tasks.csv',mimeType:'text/csv',buffer:Buffer.from(text)})
  }
  await upload(updated)
  await expect(dialog.getByText('変更を反映')).toBeEnabled()
  await upload('invalid')
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog.getByText('変更を反映')).toHaveCount(0)
  await dialog.getByText('閉じる').click()
  await open()
  expect(await download()).toEqual(source)
  await upload(updated)
  await dialog.getByText('変更を反映').click()
  await open()
  expect(await download()).toEqual(updated)
  await dialog.getByText('閉じる').click()
  await page.getByTitle('元に戻す',{exact:true}).click()
  await open()
  expect(await download()).toEqual(source)
})
