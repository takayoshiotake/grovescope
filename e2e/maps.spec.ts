import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

for (const path of ['docs/library.canvas','brain/brain.canvas','docs/grovescope-history.canvas']) {
  test('map geometry: ' + path, async ({page}) => {
    const map = JSON.parse(readFileSync(path, 'utf8'))
    await page.goto(pathToFileURL('dist/index.html').href)
    await page.locator('input[type=file]').setInputFiles(path)
    const edges = page.locator('.react-flow__edge-path')
    await expect(edges).toHaveCount(map.edges.length)
    const problems = await edges.evaluateAll((elements, data) => {
      const result: string[] = []
      for (const a of data.nodes) for (const b of data.nodes)
        if (a.id < b.id && a.x < b.x+b.width && a.x+a.width > b.x &&
            a.y < b.y+b.height && a.y+a.height > b.y) result.push(a.id+' overlaps '+b.id)
      for (const el of elements) {
        const line = el as SVGPathElement
        const id = line.closest('.react-flow__edge')!.getAttribute('data-id')
        const e = data.edges.find(edge => edge.id === id)
        const length = line.getTotalLength()
        const others = data.nodes.filter(n => n.id !== e.fromNode && n.id !== e.toNode)
        for (let d = 0; d < length; d += 4) {
          const { x, y } = line.getPointAtLength(d)
          const hit = others.find(n => x > n.x+1 && x < n.x+n.width-1 && y > n.y+1 && y < n.y+n.height-1)
          if (hit) { result.push(id+' through '+hit.id); break }
        }
      }
      return result
    }, map)
    expect(problems).toEqual([])
  })
}
test('reference layout can be cancelled and undone', async ({ page }) => {
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('input[type=file]').setInputFiles('docs/library.canvas')
  const node = page.locator('.react-flow__node[data-id="doc-quickstart.en"]')
  await expect(node).toBeVisible()
  const position = () => node.evaluate(n => (n as HTMLElement).style.transform)
  const initial = await position()
  for (const accept of [false,true]) {
    await page.getByTitle('配置・移動').click()
    page.once('dialog', d => accept ? d.accept() : d.dismiss())
    await page.getByText('参照を左から右へ', {exact:true}).click()
    if (!accept) expect(await position()).toEqual(initial)
  }
  await expect.poll(position).not.toEqual(initial)
  await page.getByTitle('元に戻す', {exact:true}).click()
  await expect.poll(position).toEqual(initial)
})
