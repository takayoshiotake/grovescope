import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
test('explicit coordinates override the grid and move descendants atomically', async ({
  page: p,
}) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  const nodes = ['a', 'b'].map((id, i) => ({
    id,
    x: 300 * i,
    y: 0,
    type: 'text',
    text: id,
    width: 180,
    height: 100,
  }))
  const edges = [{ id: 'e', fromNode: 'a', toNode: 'b', grovescope: { type: 'contains' } }]
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'test.canvas',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ nodes, edges })),
    })
  await p.getByTitle('表示設定').click()
  await p.getByLabel('グリッドに吸着').check()
  await p.getByLabel('グリッド間隔').selectOption('25')
  await p.keyboard.press('Escape')
  await p.locator('.react-flow__node[data-id="a"]').click()
  await p.getByText('位置とサイズ', { exact: true }).click()
  const form = p.locator('.geometry-fields')
  for (const [k, v] of Object.entries({ x: -31, y: 17, width: 213, height: 129 }))
    await form.locator('[name=' + k + ']').fill(String(v))
  await form.getByRole('button').click()
  const data = async () => {
    await p.getByTitle('ファイル操作').click()
    await p.getByTitle('Raw JSON').click()
    const raw = JSON.parse(await p.locator('dialog textarea').inputValue())
    await p.keyboard.press('Escape')
    return raw.nodes
  }
  expect(await data()).toMatchObject([
    { x: -31, y: 17, width: 213, height: 129 },
    { x: 269, y: 17, width: 180, height: 100 },
  ])
  await p.getByTitle('元に戻す').click()
  expect(await data()).toEqual(nodes)
})

test('drag aligns the top left to the selected grid interval', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  await p.getByTitle('表示設定').click()
  await p.getByLabel('グリッドに吸着').check()
  await p.getByLabel('グリッド間隔').selectOption('25')
  await p.keyboard.press('Escape')
  const nodes = [{ id: 'a', x: 13, y: 17, type: 'text', text: 'a', width: 180, height: 100 }]
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'test.canvas',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ nodes })),
    })
  const n = p.locator('.react-flow__node')
  await expect.poll(async () => (await n.boundingBox())?.x ?? 0).toBeGreaterThan(100)
  const b = (await n.boundingBox())!
  await p.mouse.move(b.x + 50, b.y + 40)
  await p.mouse.down()
  await p.mouse.move(b.x + 115, b.y + 99, { steps: 12 })
  await p.mouse.up()
  await p.getByTitle('ファイル操作').click()
  await p.getByTitle('Raw JSON').click()
  const [a] = JSON.parse(await p.locator('dialog textarea').inputValue()).nodes
  expect(a.x).toBeGreaterThan(25)
  expect(a.x % 25).toBe(0)
  expect(a.y % 25).toBe(0)
})
