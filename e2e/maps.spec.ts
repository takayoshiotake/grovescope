import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFileSync, writeFileSync } from 'node:fs'

for (const path of ['docs/library.canvas','brain/brain.canvas','docs/grovescope-history.canvas']) {
  test('map geometry: ' + path, async ({page}, info) => {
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
    await page.evaluate(() => document.fonts.ready.then(() => true))
    const graph = page.locator('.react-flow').first()
    await expect.poll(() => graph.evaluate(el => {
      const bounds = el.getBoundingClientRect()
      return [...el.querySelectorAll('.react-flow__node')].every(node => {
        const r = node.getBoundingClientRect()
        return r.left >= bounds.left && r.top >= bounds.top && r.right <= bounds.right &&
          r.bottom <= bounds.bottom && r.width > 0
      })
    })).toBe(true)
    const collisions = await graph.evaluate(el => {
      const cards = [...el.querySelectorAll('.react-flow__node')]
      const labels = [...el.querySelectorAll('.react-flow__edge-text')]
      const pairs: string[][] = []
      for (const [i, label] of labels.entries()) {
        const a = label.getBoundingClientRect()
        for (const other of [...cards, ...labels.slice(i + 1)]) {
          const b = other.getBoundingClientRect()
          if (Math.min(a.right,b.right) - Math.max(a.left,b.left) > 1 &&
              Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > 1)
            pairs.push([label.closest('.react-flow__edge')!.getAttribute('data-id')!,
              other.closest('[data-id]')?.getAttribute('data-id') ?? '?'])
        }
      }
      return { labels: labels.length, pairs }
    })
    const report = { path, problems, ...collisions }
    console.log('visual review', JSON.stringify(report))
    writeFileSync(info.outputPath('layout.json'), JSON.stringify(report,null,2))
    await graph.screenshot({path:info.outputPath('overview.png'), animations:'disabled'})
    if (map.edges.some(e => e.label)) expect(collisions.labels).toBeGreaterThan(0)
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
