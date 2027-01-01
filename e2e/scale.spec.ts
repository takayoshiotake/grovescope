import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'

for (const count of [1000, 10000]) {
  for (const deep of [false, true]) {
    test(`graph ${count} ${deep ? 'chain' : 'flat'}`, async ({ page }) => {
      test.setTimeout(180_000)
      const nodes = Array.from({ length: count }, (_, i) => ({
        id: 'n' + i, type: 'text', text: 'note' + String(i).padStart(5, '0'),
        x: (i % 100) * 240, y: Math.floor(i / 100) * 160, width: 200, height: 120,
      }))
      const edges = deep ? nodes.slice(1).map((node, i) => ({
        id: 'e' + i, fromNode: nodes[i].id, toNode: node.id, grovescope: { type: 'contains' },
      })) : []
      const buffer = Buffer.from(JSON.stringify({ nodes, edges }))
      await page.goto(pathToFileURL('dist/index.html').href)
      const search = page.getByLabel('検索', { exact: true })
      const frame = () => page.evaluate(() => new Promise<number>(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())))))
      const now = () => page.evaluate(() => performance.now())
      const start = await now()
      await page.locator('input[type=file]').first().setInputFiles({
        name: 'scale.canvas', mimeType: 'application/json', buffer,
      })
      await page.locator(`.react-flow__node[data-id="n${count - 1}"]`).waitFor({ timeout: 90000 })
      await expect(search).toBeEditable()
      const open = Math.round(await frame() - start)
      console.log('canvas-bench', { count, deep, open })
      const times: number[] = []
      for (const i of [0, count - 1, count / 2, 1, count - 2]) {
        const before = await now()
        await search.fill(nodes[i].text)
        await page.locator(`select[aria-label="検索結果"] option[value="n${i}"]`).waitFor({
          state: 'attached', timeout: 30000,
        })
        times.push(Math.round(await frame() - before))
      }
      console.log('canvas-bench', { count, deep, searchMs: times.join(',') })
    })
  }
}
