import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'

async function open(page: Page, doc: unknown) {
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('input[type=file]').setInputFiles({
    name:'main.canvas', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(doc)),
  })
  await page.getByLabel('ビュー',{exact:true}).selectOption({ label:'エクスプローラー' })
}

test('distinguish equal names, incoming edges, unresolved external IDs and review tags', async ({page}) => {
  const doc = {
    "nodes": [
      {
        "id": "eqq9gmu",
        "type": "text",
        "text": "検査",
        "x": 1200,
        "y": 0,
        "width": 240,
        "height": 150
      },
      {
        "id": "pllv4c9",
        "type": "text",
        "text": "申請",
        "x": 0,
        "y": 0,
        "width": 240,
        "height": 150
      },
      {
        "id": "mi07qzq",
        "type": "text",
        "text": "旧案",
        "x": 300,
        "y": 0,
        "width": 240,
        "height": 150
      },
      {
        "id": "rbw4cdh",
        "type": "text",
        "text": "新案",
        "x": 600,
        "y": 0,
        "width": 240,
        "height": 150,
        "grovescope": {
          "links": [
            {
              "file": "rules.canvas",
              "node": "avfi0yl"
            }
          ]
        }
      },
      {
        "id": "xlc4cdq",
        "type": "text",
        "text": "出荷",
        "x": 900,
        "y": 0,
        "width": 240,
        "height": 150
      },
      {
        "id": "avfi0yl",
        "type": "text",
        "text": "検査",
        "x": 1500,
        "y": 0,
        "width": 240,
        "height": 150
      }
    ],
    "edges": [
      {
        "id": "e0",
        "fromNode": "pllv4c9",
        "toNode": "xlc4cdq",
        "grovescope": {
          "type": "contains"
        }
      },
      {
        "id": "e1",
        "fromNode": "xlc4cdq",
        "toNode": "eqq9gmu",
        "grovescope": {
          "type": "depends_on"
        }
      },
      {
        "id": "e2",
        "fromNode": "rbw4cdh",
        "toNode": "mi07qzq",
        "grovescope": {
          "type": "references"
        }
      },
      {
        "id": "e3",
        "fromNode": "pllv4c9",
        "toNode": "rbw4cdh",
        "grovescope": {
          "type": "contains"
        }
      }
    ]
  }
  Object.assign(doc.nodes[2], {grovescope:{tags:['decision','要再検討']}})
  await open(page,doc)
  const nav = page.getByLabel('探索',{exact:true})
  const mode = page.getByLabel('探し方')
  const details = page.getByLabel('ノード詳細')
  await nav.getByRole('button',{name:'出荷',exact:true}).click()
  await details.getByText('依存 · 検査').click()
  await expect(details).toContainText('eqq9gmu')
  await expect(details).toContainText('依存 · 出荷')
  await mode.selectOption('点検')
  await expect(nav).toContainText('要再検討')
  await nav.getByText(/新案/).click()
  await expect(details).toContainText('未解決 · rules.canvas / avfi0yl')
  await mode.selectOption('タグ')
  await page.getByLabel('タグで探す').selectOption('decision')
  await nav.getByText('旧案').click()
  await expect(page.locator('.reader')).toContainText('旧案')
  await page.getByRole('button',{name:'連続表示'}).click()
  await expect(page.locator('.reader article')).toHaveCount(6)
  const view = page.getByLabel('ビュー',{exact:true})
  await view.selectOption('グラフ')
  await expect(page.locator('.react-flow__node.selected')).toHaveAttribute('data-id','mi07qzq')
  await view.selectOption('文書')
  await expect(details).toContainText('mi07qzq')
})

test('1000 nodes: bounded initial list and full search', async ({page}) => {
  const nodes = Array.from({length:1000},(_,i) => ({
    id:String(i),type:'text',text:'item-'+i,x:i%40*300,y:Math.floor(i/40)*200,width:240,height:150
  }))
  await open(page,{nodes,edges:[]})
  await expect(page.locator('.reader article')).toHaveCount(1)
  const nav = page.getByLabel('探索',{exact:true})
  await expect(nav.locator('[aria-current]')).toHaveCount(80)
  await nav.getByText('さらに表示').click()
  await expect(nav.locator('[aria-current]')).toHaveCount(160)
  await page.getByRole('searchbox').fill('item-999')
  await expect(page.locator('.reader')).toContainText('item-999')
  await expect(nav.locator('[aria-current]')).toHaveCount(1)
  await page.getByText('絞り込みを解除して階層で表示').press('Enter')
  await expect(nav.getByText('item-999',{exact:true})).toBeFocused()
  expect(await nav.locator('[aria-current]').count()).toBeLessThanOrEqual(80)
  await expect(page.getByRole('searchbox')).toHaveValue('')
})

test('handoff uses task dependencies and never includes blocked tasks as ready', async ({page}) => {
  const nodes = ['prepare','ship','hold'].map((id,i) => ({
    id, type:'text', text:id, x:i*300, y:0, width:200, height:100,
    grovescope:{ task:{status:i === 0 ? 'completed' : 'todo'} }
  }))
  const edges = ['ship','hold'].map((id,i) => ({
    id:'edge'+i, fromNode:id, toNode:nodes[i].id, grovescope:{type:'depends_on'}
  }))
  await open(page,{nodes,edges})
  await page.getByLabel('探し方').selectOption('着手可能')
  const nav = page.getByLabel('探索',{exact:true})
  await expect(nav.locator('[aria-current]')).toHaveCount(1)
  await nav.getByText('ship',{exact:true}).click()
  await page.getByText('引き継ぎメモ').click()
  await expect(page.getByLabel('引き継ぎ内容')).toHaveValue(/main.canvas \/ ship[\s\S]*依存 \/ prepare/)
})

test('restore the reading position when returning to a long note', async ({page}) => {
  await page.setViewportSize({width:1280,height:720})
  await open(page,{nodes:['first','next'].map((id,i) => ({
    id,type:'text',text:id+'\n\n'+(i ? '' : 'paragraph\n\n'.repeat(100)),x:i*300,y:0,width:240,height:150
  })),edges:[]})
  const pane = page.locator('.explorer > div').first()
  await pane.evaluate(el => {el.scrollTop = 300})
  await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBe(300)
  const view = page.getByLabel('ビュー',{exact:true})
  await view.selectOption('グラフ')
  await view.selectOption({label:'エクスプローラー'})
  await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBe(300)
  await page.getByLabel('探索',{exact:true}).getByText('next',{exact:true}).click()
  await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBe(0)
  await expect(pane.getByRole('heading',{name:'next',exact:true})).toBeVisible()
  await pane.getByText('戻る',{exact:true}).click()
  await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBe(300)
})

for (const width of [320,390,1280,1363]) {
  test('reading and navigation audit '+width,async ({page}) => {
    await page.setViewportSize({width,height:800})
    const nodes = ['親','同名','同名','見直し'].map((text,i) => ({
      type:'text', id:'item-'+i, text:'# '+text+'\n\n本文', x:i*250, y:0, width:220,height:140,
      grovescope:{tags:i === 3 ? ['要再検討'] : ['設計']},
    }))
    await open(page,{nodes,edges:[
      {id:'e',fromNode:'item-0',toNode:'item-1',grovescope:{type:'contains'}},
      {id:'r',fromNode:'item-1',toNode:'item-2',label:'採用理由',grovescope:{type:'references'}},
    ]})
    const nav = page.getByLabel('探索',{exact:true})
    const bar = page.locator('.reading-tools')
    const read = page.locator('.reader')
    const metrics = await page.locator('.explorer').evaluate(root => {
      const controls = [...root.querySelectorAll('button,select')].map(el => el.getBoundingClientRect()).filter(r => r.width)
      return {
        width:innerWidth,
        minHeight:Math.min(...controls.map(r => r.height)),
        overflow:Math.max(...[document.body,root,...root.children].map(el => el.scrollWidth-el.clientWidth)),
        headingTop:root.querySelector('h3')!.getBoundingClientRect().top
      }
    })
    console.log('ui audit',JSON.stringify(metrics))
    expect(metrics.overflow).toBeLessThanOrEqual(1)
    expect(metrics.minHeight).toBeGreaterThanOrEqual(width < 850 ? 44 : 36)
    expect(metrics.headingTop).toBeLessThan(width < 850 ? 425 : 280)
    await nav.getByText('すべて折りたたむ').click()
    await expect(nav.getByText('item-1')).toHaveCount(0)
    await nav.getByText('すべて展開').click()
    await nav.getByRole('button',{name:/同名.*item-1/}).press('Enter')
    await expect(read.getByRole('heading')).toHaveText('同名')
    await expect(page.getByRole('navigation',{name:'親階層'})).toContainText('親')
    await bar.getByText('探索',{exact:true}).click()
    await expect(nav).toBeHidden()
    if (width < 850) {
      await bar.getByText('詳細').click()
      await expect(page.getByLabel('ノード詳細')).toBeFocused()
      await page.getByText('本文に戻る').click()
      await expect(bar.getByText('詳細')).toBeFocused()
    }
    await expect(page.getByLabel('ノード詳細')).toContainText('参照・採用理由')
    await bar.getByText('探索',{exact:true}).click()
    const mode = page.getByLabel('探し方')
    await expect(mode).toBeFocused()
    await mode.selectOption('タグ')
    await expect(page.getByLabel('タグで探す')).toContainText('設計（3）')
    await mode.selectOption('点検')
    await page.getByLabel('点検項目').selectOption('要再検討')
    await expect(nav.locator('[aria-current]')).toHaveCount(1)
    await page.getByLabel('点検項目').selectOption('未解決')
    await expect(nav).toContainText('該当する指摘はありません')
    await read.getByText('グラフで表示').click()
    await expect(page.locator('.react-flow__node.selected')).toHaveAttribute('data-id','item-1')
  })
}

test('preview a decision and return to the original search', async ({page}) => {
  await open(page,JSON.parse(readFileSync('brain/brain.canvas','utf8')))
  const search = page.getByRole('searchbox')
  await search.fill('判断と結果を分ける')
  const nav = page.getByLabel('探索',{exact:true})
  await page.getByLabel('探し方').selectOption('参照')
  await expect(nav).toContainText('Canvas 未読込')
  await nav.getByRole('button',{name:'接続先と接続元の抜粋'}).click()
  const example = nav.getByRole('button',{name:/適用例 · .*CSV 変換の撤去/})
  await expect(example).toContainText('移行を想定した')
  await example.click()
  await expect(search).toHaveValue('')
  const bar = page.locator('.reading-tools')
  const back = bar.getByText('戻る',{exact:true})
  const next = bar.getByText('進む',{exact:true})
  await back.focus()
  await page.keyboard.press('Enter')
  await expect(next).toBeFocused()
  await expect(search).toHaveValue('判断と結果を分ける')
  await expect(example).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(back).toBeFocused()
  await expect(search).toHaveValue('')
})

test('reverse tab exits the canvas without creating a child', async ({page}) => {
  await page.goto(pathToFileURL('dist/index.html').href)
  await page.locator('nav [title="テキスト"]').click()
  await page.locator('#primary').focus()
  await page.keyboard.press('Escape')
  await expect(page.locator('main')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.locator('main')).not.toBeFocused()
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await page.locator('main').focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
})

test('hierarchy keys cross a page without changing the open node', async ({page}) => {
  const nodes = Array.from({length:82},(_,i) => ({
    id:String(i),type:'text',text:'row-'+i,x:i*260,y:0,width:240,height:150
  }))
  await open(page,{nodes,edges:nodes.slice(1).map(n => ({
    id:'e'+n.id,fromNode:'0',toNode:n.id,grovescope:{type:'contains'}
  }))})
  const nav = page.getByLabel('探索',{exact:true})
  const row = (i:number) => nav.getByText('row-'+i,{exact:true})
  await row(0).click()
  await row(0).press('ArrowLeft')
  await expect(row(1)).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(row(1)).toBeFocused()
  await page.keyboard.press('End')
  await expect(row(81)).toBeFocused()
  await page.keyboard.press('Home')
  await expect(row(0)).toBeFocused()
  await row(79).press('ArrowDown')
  await expect(row(80)).toBeFocused()
  await expect(page.locator('.reader article')).toContainText('row-0')
  await page.keyboard.press('ArrowLeft')
  await expect(row(0)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('.reader article')).toContainText('row-1')
  await expect(row(1)).toBeFocused()
})

test('child list and tiles separate shortcuts and preserve the canvas', async ({page}) => {
  const nodes = ['設計','認証','参照先','孫'].map((text,i)=>({
    id:String(i),text,type:'text',x:i*300,y:0,width:240,height:150,
    grovescope:{tags:['分類'+i]}
  }))
  const edges = ['contains','references','contains'].map((type,i)=>({
    id:'edge'+i,fromNode:i===2?'1':'0',toNode:String(i+1),grovescope:{type}
  }))
  await open(page,{nodes,edges})
  await page.getByLabel('探索',{exact:true}).getByText('設計',{exact:true}).click()
  const area = page.getByRole('navigation',{name:'直下の項目'})
  await expect(area.locator('li')).toHaveCount(1)
  await expect(area).not.toContainText('孫')
  await area.getByLabel('子ノードの表示').selectOption('タイル')
  await expect(area).toContainText('分類1')
  await area.getByRole('button',{name:/参照先/}).press('Enter')
  await expect(page.locator('.reader article').getByRole('heading',{name:'参照先',exact:true})).toBeFocused()
  await page.locator('.reading-tools').getByText('戻る',{exact:true}).click()
  await expect(area.getByRole('button',{name:/参照先/})).toBeFocused()
  await expect(area.getByLabel('子ノードの表示')).toHaveValue('タイル')
  await area.getByRole('button',{name:/認証/}).click()
  await expect(area).toContainText('孫')
  await area.getByLabel('子ノードの表示').selectOption('一覧')
  await page.locator('.reading-tools').getByText('戻る',{exact:true}).press('Enter')
  await expect(area.getByLabel('子ノードの表示')).toHaveValue('タイル')
  await expect(area.getByRole('button',{name:/認証/})).toBeFocused()
  await page.locator('.reading-tools').getByText('進む',{exact:true}).press('Enter')
  await expect(area.getByLabel('子ノードの表示')).toHaveValue('一覧')
  await expect(area).toContainText('孫')
  const pending = page.waitForEvent('download')
  await page.getByTitle('保存',{exact:true}).click()
  expect(JSON.parse(readFileSync(await (await pending).path(),'utf8'))).toEqual({nodes,edges})
})

test('F2 edits the focused hierarchy row and keeps the previous note in history', async ({page}) => {
  await page.setViewportSize({width:1280,height:720})
  await open(page,{nodes:['first','next'].map((id,i) => ({
    id,type:'text',text:id,x:i*300,y:0,width:240,height:150
  })),edges:[]})
  const row = page.locator('[data-row-id="next"]')
  await page.locator('[data-row-id="first"]').press('ArrowDown')
  await expect(row).toBeFocused()
  await row.press('Shift+F2')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await row.press('F2')
  const source = page.getByRole('textbox',{name:'Markdown 原文'})
  await expect(source).toBeFocused({timeout:3000})
  await expect(source).toHaveValue('next')
  await source.fill('next\n\n追記')
  await page.getByRole('button',{name:'反映',exact:true}).click()
  await expect(row).toBeFocused()
  await expect(page.locator('.reader')).toContainText('追記')
  await page.getByRole('button',{name:'戻る',exact:true}).click()
  await expect(page.locator('.reader h3')).toHaveText('first')
})

test('return to search when editing removes the focused result', async ({page}) => {
  await open(page,{nodes:[{id:'memo',type:'text',text:'検討中',x:0,y:0,width:240,height:150}],edges:[]})
  const search = page.getByRole('searchbox')
  await search.fill('検討中')
  const row = page.locator('[data-row-id="memo"]')
  await row.press('F2')
  await page.getByRole('textbox',{name:'Markdown 原文'}).fill('決定済み')
  await page.getByRole('button',{name:'反映',exact:true}).click()
  await expect(row).toHaveCount(0)
  await expect(search).toHaveValue('検討中')
  await expect(search).toBeFocused({timeout:3000})
  await search.clear()
  await expect(row).toHaveText('決定済み')
})

test('search reaches folded children and supports keyboard navigation across batches', async ({page}) => {
  const nodes = Array.from({length:82},(_,i) => ({
    id:String(i),type:'text',text:i ? '候補'+i : '親',x:i*260,y:0,width:240,height:150
  }))
  await open(page,{nodes,edges:nodes.slice(1).map(n => ({
    id:'e'+n.id,fromNode:'0',toNode:n.id,grovescope:{type:'contains'}
  }))})
  await page.getByRole('button',{name:'すべて折りたたむ'}).click()
  const search = page.getByRole('searchbox')
  await search.fill('候補')
  const rows = page.locator('[data-row-id]')
  await search.press('ArrowDown')
  await expect(rows.first()).toBeFocused({timeout:3000})
  await rows.nth(79).press('ArrowDown')
  await expect(rows.nth(80)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(rows.nth(79)).toBeFocused()
  await expect(page.getByLabel('探し方')).toHaveValue('階層')
  await expect(page.getByLabel('探し方').locator('option',{hasText:'検索結果'})).toHaveCount(0)
  await search.clear()
  await expect(rows).toHaveCount(1)
})

test('edit the paragraph in view without scrolling back to the heading', async ({page}) => {
  await page.setViewportSize({width:1280,height:720})
  const body = Array.from({length:100},(_,i) => '段落🌱'+i).join('\r\n\r\n')
  const text = '# 見出し\r\n\r\n'+body
  await open(page,{nodes:[{id:'long',type:'text',text,x:0,y:0,width:230,height:140}],edges:[]})
  const pane = page.locator('.explorer > div').first()
  const target = pane.getByText('段落🌱60',{exact:true})
  const edit = pane.getByRole('button',{name:'編集',exact:true})
  await expect(edit).toHaveCount(1)
  await target.evaluate(el => {
    const pane = el.closest('.reader')!.parentElement!.parentElement!
    pane.scrollTop += el.getBoundingClientRect().top - pane.querySelector('.reading-tools')!.getBoundingClientRect().bottom - 3
  })
  const top = await pane.evaluate(el => el.scrollTop)
  expect(top).toBeGreaterThan(500)
  await expect(edit).toBeInViewport({timeout:3000})
  // Click at the visible position without Playwright scrolling the sticky control.
  const box = (await edit.boundingBox())!
  await page.mouse.click(box.x + box.width/2, box.y + box.height/2)
  const source = page.getByRole('textbox',{name:'Markdown 原文'})
  await expect(source).toBeFocused()
  expect(await source.evaluate((el:HTMLTextAreaElement) => el.selectionStart)).toBe(text.replaceAll('\r\n','\n').indexOf('段落🌱60'))
  await page.keyboard.insertText('追記')
  await page.getByRole('button',{name:'反映',exact:true}).click()
  await expect(edit).toBeFocused()
  await expect(pane.getByText('追記段落🌱60',{exact:true})).toBeInViewport()
  expect(await pane.evaluate(el => el.scrollTop)).toBe(top)
  await pane.getByText('連続表示',{exact:true}).click()
  await expect(pane.locator('.doc-head').getByText('編集',{exact:true})).toHaveCount(1)
  await expect(edit).toHaveCount(1)
})

test('edit a child in place from list and tiles', async ({page}) => {
  const nodes = ['親','子'].map((text,i)=>({id:String(i),type:'text',text,x:i*300,y:0,width:240,height:150}))
  await open(page,{nodes,edges:[{id:'e',fromNode:'0',toNode:'1',grovescope:{type:'contains'}}]})
  await page.locator('[data-row-id="0"]').click()
  const area = page.getByRole('navigation',{name:'直下の項目'})
  const child = area.locator('li button')
  let value = '子'
  for (const mode of ['一覧','タイル']) {
    await area.getByLabel('子ノードの表示').selectOption(mode)
    await child.press('F2')
    const source = page.getByRole('textbox',{name:'Markdown 原文'})
    await expect(source).toHaveValue(value)
    value += mode
    await source.fill(value)
    await page.getByRole('button',{name:'反映',exact:true}).click()
    await expect(child).toBeFocused()
    await expect(child).toContainText(value)
    await expect(page.locator('.reader h3')).toHaveText('親')
  }
})

test('return to the selected hierarchy row beyond the initial window', async ({page}) => {
  const nodes = Array.from({length:105},(_,i)=>({id:String(i),type:'text',text:'item-'+i,x:i*250,y:0,width:240,height:150}))
  await open(page,{nodes,edges:[]})
  await page.locator('[data-row-id="0"]').press('End')
  const last = page.locator('[data-row-id="104"]')
  await last.press('Enter')
  const view = page.getByLabel('ビュー',{exact:true})
  await view.selectOption('グラフ')
  await view.selectOption({label:'エクスプローラー'})
  await expect(last).toBeInViewport()
  await expect(last).toHaveAttribute('aria-current','true')
  await expect(page.locator('.reader h3')).toHaveText('item-104')
})
