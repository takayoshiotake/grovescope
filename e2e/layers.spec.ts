import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
test('root canvases overlay without leaking nodes or undo history', async ({ page: p }, info) => {
  const dir = info.outputPath('folder')
  mkdirSync(dir + '/nested', { recursive: true })
  for (const file of ['a', 'b', 'nested/c'])
    writeFileSync(
      dir + '/' + file + '.canvas',
      JSON.stringify({
        nodes: ['same', 'other'].map((id, i) => ({
          id,
          x: i * 300,
          y: 0,
          width: 200,
          height: 100,
          type: 'text',
          text: file,
        })),
        edges: [{ id: 'link', fromNode: 'same', toNode: 'other' }],
      }),
    )
  await p.goto(pathToFileURL('dist/index.html').href)
  const menu = p.getByTitle('ワークスペース')
  await menu.click()
  const chooser = p.waitForEvent('filechooser')
  await p.getByRole('button', { name: 'フォルダを開く', exact: true }).click()
  await (await chooser).setFiles(dir)
  const select = p.getByLabel('編集するファイル')
  await expect(select.locator('option')).toHaveCount(2)
  await p.getByLabel('b.canvas', { exact: true }).check()
  await expect(p.locator('.react-flow__node.reference-layer')).toHaveCount(2)
  await expect(p.locator('.react-flow__edge.reference-layer')).toHaveCount(1)
  await p.keyboard.press('Escape')
  await p.locator('nav [title="テキスト"]').click()
  await menu.click()
  await select.selectOption('1')
  await p.keyboard.press('Escape')
  const download = p.waitForEvent('download')
  await p.getByTitle('保存', { exact: true }).click()
  const d = await download
  expect(d.suggestedFilename()).toBe('b.canvas')
  const data = JSON.parse(readFileSync(await d.path(), 'utf8'))
  expect(data.nodes.map((n: { text: string }) => n.text)).toEqual(['b', 'b'])
  expect(data.edges).toHaveLength(1)
  await menu.click()
  await select.selectOption('0')
  await p.getByText('単独表示').click()
  await p.keyboard.press('Escape')
  await expect(p.locator('.react-flow__node')).toHaveCount(3)
  await p.keyboard.press('Control+z')
  await expect(p.locator('.react-flow__node')).toHaveCount(2)
})
test('link to the same id in another file', async ({ page: p }, info) => {
  const dir = info.outputPath('folder')
  mkdirSync(dir + '/nested', { recursive: true })
  for (const file of ['a', 'b', 'nested/c'])
    writeFileSync(
      dir + '/' + file + '.canvas',
      JSON.stringify({
        nodes: ['same', 'other'].map((id, i) => ({
          id,
          x: i * 300,
          y: 0,
          width: 200,
          height: 100,
          type: 'text',
          text: file,
        })),
        edges: [{ id: 'link', fromNode: 'same', toNode: 'other' }],
      }),
    )
  await p.goto(pathToFileURL('dist/index.html').href)
  const menu = p.getByTitle('ワークスペース')
  await menu.click()
  const chooser = p.waitForEvent('filechooser')
  await p.getByRole('button', { name: 'フォルダを開く', exact: true }).click()
  await (await chooser).setFiles(dir)
  const select = p.getByLabel('編集するファイル')
  await expect(select.locator('option')).toHaveCount(2)
  await p.keyboard.press('Escape')
  await p.locator('[data-id="same"]').click()
  await p.getByText(/別のCanvasを参照/).click()
  await p.getByLabel('参照ノードを追加').selectOption('same')
  await p.getByRole('button', { name: '重ねて表示', exact: true }).click()
  await expect(p.locator('.react-flow__edge.workspace-link')).toHaveCount(1)
  await p.getByText('重ね表示を解除').click()
  await expect(p.locator('.react-flow__edge.workspace-link')).toHaveCount(0)
  await p.getByText('b.canvas / b').click()
  await expect(p.locator('.react-flow__node.selected')).toContainText('b')
  await menu.click()
  await expect(select).toHaveValue('1')
})
