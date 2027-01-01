import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'

for (const deep of [false,true]) test('explorer response: '+(deep?'chain':'flat'), async ({page}) => {
  test.setTimeout(120000)
  const size = Number(process.env.GROVESCOPE_SCALE ?? 10000)
  const nodes = Array.from({length:size},(_,i) => ({
    id:String(i),type:'text',text:'entry-'+String(i).padStart(6,'0'),
    x:i%40*300,y:Math.floor(i/40)*200,width:240,height:150
  }))
  const edges = deep ? nodes.slice(1).map((n,i) => ({
    id:'e'+i,fromNode:String(i),toNode:n.id,grovescope:{type:'contains'}
  })) : []
  const buffer = Buffer.from(JSON.stringify({nodes,edges}))
  await page.goto(pathToFileURL('dist/index.html').href)
  const nav = page.getByLabel('探索',{exact:true})
  const search = page.getByRole('searchbox')
  const frame = () => page.evaluate(() => new Promise<number>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())))))
  const start = await frame()
  await page.locator('input[type=file]').first().setInputFiles({name:'scale.canvas',mimeType:'application/json',buffer})
  await page.locator('.react-flow__node[data-id="0"]').waitFor({timeout:60000})
  const graph = await frame()
  const graphTimes:number[] = []
  for (const i of [size-1,0,size-2,1,size-1]) {
    const before = await frame()
    await search.fill(nodes[i].text)
    await page.locator(`select[aria-label="検索結果"] option[value="${i}"]`).waitFor({state:'attached'})
    graphTimes.push(Math.round((await frame())-before))
  }
  console.log('graph-search-ms',JSON.stringify({size,deep,graphTimes,
    median:[...graphTimes].sort((a,b)=>a-b)[2]}))
  if (deep) {
    // A text search dims nonmatches but must not hide the path to the match.
    await expect(page.locator('.react-flow__edge[data-id="e0"]')).toHaveCount(1)
    await expect(page.locator('.react-flow__node[data-id="0"]')).toHaveClass(/dim/)
  }
  await search.clear()
  await expect(page.getByLabel('検索結果',{exact:true})).toHaveCount(0)
  const switchStart = await frame()
  await page.getByLabel('ビュー',{exact:true}).selectOption({label:'エクスプローラー'})
  await nav.locator('[aria-current]').first().waitFor()
  const explorer = await frame()
  const times:number[] = []
  for (const i of [size-1,0,size-2,1,size-1]) {
    const label = nodes[i].text
    const before = await frame()
    await search.fill(label)
    await nav.getByText(label,{exact:true}).waitFor()
    await expect(page.locator('.reader article')).toContainText(label)
    times.push(Math.round((await frame())-before))
  }
  const before = await frame()
  await page.getByText('絞り込みを解除して階層で表示').press('Enter')
  await expect(nav.getByText(nodes[size-1].text,{exact:true})).toBeFocused()
  const restore = await frame()
  console.log('scale-ms',JSON.stringify({size,deep,graph:Math.round(graph-start),
    explorer:Math.round(explorer-switchStart),times,median:[...times].sort((a,b)=>a-b)[2],
    restore:Math.round(restore-before)}))

  await search.fill(nodes[size-1].text)
  await expect(page.locator('.reader article')).toContainText(nodes[size-1].text)
  await page.getByLabel('ビュー',{exact:true}).selectOption('グラフ')
  await expect(page.locator('.react-flow__node[data-id="0"]')).toHaveClass(/dim/)
  await expect(page.locator(`.react-flow__node[data-id="${size-1}"]`)).not.toHaveClass(/dim/)
  await search.fill(nodes[0].text)
  await page.getByLabel('検索結果',{exact:true}).selectOption('0')
  await expect(page.locator('.react-flow__node[data-id="0"]')).toBeInViewport()
  await search.fill(nodes[size-1].text)
  const picker = page.getByLabel('検索結果',{exact:true})
  await picker.press('ArrowDown')
  const target = page.locator(`.react-flow__node[data-id="${size-1}"]`)
  await expect(target).toBeInViewport()
  await expect(target).toHaveClass(/selected/)
  await expect(search).toHaveValue('')
  await expect(target).toBeFocused()
  await page.keyboard.press('F2')
  await expect(page.getByLabel('Markdown 原文')).toHaveValue(nodes[size-1].text)
  await page.keyboard.press('Escape')
  await expect(target).toBeFocused()
})
