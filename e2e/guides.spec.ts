import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
test('drag, release, bypass and persist guides', async ({ page: p }) => {
  await p.goto(pathToFileURL('dist/index.html').href)
  const nodes = [0, 1].map((i) => ({
    id: String(i),
    type: 'text',
    text: 'node',
    x: 300 * i,
    y: 50 * i,
    width: 180,
    height: 100,
  }))
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'test.canvas',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ nodes })),
    })
  const item = p.locator('.react-flow__node[data-id="1"]'),
    other = p.locator('.react-flow__node[data-id="0"]')
  await expect(item).toBeVisible()
  await expect.poll(async () => (await other.boundingBox())?.x ?? 0).toBeGreaterThan(100)
  async function drag(y: number) {
    const r = (await item.boundingBox())!
    await p.mouse.move(r.x + 60, r.y + 45)
    await p.mouse.down()
    await p.mouse.move(r.x + 75, r.y + 45, { steps: 5 })
    await p.mouse.move(r.x + 60, r.y + 45 + y, { steps: 10 })
  }
  await drag((await other.boundingBox())!.y - (await item.boundingBox())!.y + 2)
  await expect(p.locator('.guide.smart.y')).toBeVisible()
  await p.mouse.up()
  await expect(p.locator('.guide.smart')).toHaveCount(0)
  expect((await item.boundingBox())!.y).toBeCloseTo((await other.boundingBox())!.y, 0)
  await p.keyboard.down('Alt')
  await drag(5)
  await p.mouse.up()
  await p.keyboard.up('Alt')
  expect((await item.boundingBox())!.y).toBeGreaterThan((await other.boundingBox())!.y + 3)
  await p.getByTitle('配置・移動').click()
  await p.getByTitle('ガイドライン').click()
  await p.getByText('＋ 垂直').click()
  p.once('dialog', (d) => d.accept('123'))
  await p.getByRole('button', { name: /^X / }).click()
  await p.getByText('固定', { exact: true }).click()
  await p.keyboard.press('Escape')
  await p.getByTitle('ファイル操作').click()
  await p.getByTitle('Raw JSON').click()
  expect(JSON.parse(await p.locator('dialog textarea').inputValue()).grovescope.guides).toEqual([
    { axis: 'x', position: 123, locked: true },
  ])
})
