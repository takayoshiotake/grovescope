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
  await page.getByLabel('探索',{exact:true}).getByText('next',{exact:true}).click()
  await expect(pane.getByRole('button',{name:'next',exact:true})).toBeVisible()
  await pane.getByText('戻る',{exact:true}).click()
  await expect.poll(() => pane.evaluate(el => el.scrollTop)).toBe(300)
})
