import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

test('open the project knowledge graph in the offline editor and save it intact', async ({page}) => {
  const path = 'brain/brain.canvas'
  const source = JSON.parse(readFileSync(path, 'utf8'))
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('input[type=file]').setInputFiles(path)
  await expect(page.locator('.react-flow__node')).toHaveCount(source.nodes.length)
  const download = page.waitForEvent('download')
  await page.getByTitle('保存', {exact:true}).click()
  const saved = await download
  expect(JSON.parse(readFileSync(await saved.path(), 'utf8'))).toEqual(source)
})
