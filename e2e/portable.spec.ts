import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.beforeEach(async ({ page }) => {
  await page.route('http://localhost/', route =>
    route.fulfill({contentType:'text/html',body:readFileSync('dist/index.html')}))
  await page.goto('http://localhost/')
})

test('edit one line, download, reopen and compare all Canvas fields', async ({page}) => {
  const common = { y:0, width:210, height:130, vendor:{ flags:[true,2] } }
  const doc = {
    vendor:{ schema:3 },
    nodes:[
      {...common,id:'g',type:'group',label:'資料',x:-50,y:-70,width:850,height:300},
      {...common,id:'t',type:'text',text:'先頭  \r\n修正前\r\n末尾\n補足',x:0},
      {...common,id:'f',type:'file',file:'note.md',subpath:'#one',x:260},
      {...common,id:'l',type:'link',url:'https://example.org/',x:520},
    ],
    edges:[{id:'e',fromNode:'t',toNode:'f',fromSide:'right',toSide:'left',vendor:{weight:0}}],
  }
  const input = page.locator('input[type=file]').first()
  await input.setInputFiles({name:'sample.canvas',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))})
  await page.locator('.react-flow__node[data-id="t"]').click()
  await page.locator('aside textarea').first().fill('先頭  \n修正後\n末尾\n補足')
  await page.getByText('拡大編集',{exact:true}).last().click()
  const source = page.getByRole('textbox',{name:'Markdown 原文'})
  await expect(source).toHaveValue('先頭  \n修正後\n末尾\n補足')
  await source.fill('先頭  \n修正後！\n末尾\n補足')
  await page.getByRole('button',{name:'反映',exact:true}).click()
  await expect(page.locator('.react-flow__node[data-id="t"] .body')).toContainText('修正後！')
  doc.nodes[1].text = '先頭  \r\n修正後！\r\n末尾\n補足'
  for (let i=0;i<2;i++) {
    const pending = page.waitForEvent('download')
    await page.getByTitle('保存',{exact:true}).click()
    const file = await pending
    const data = readFileSync(await file.path())
    expect(JSON.parse(data.toString())).toEqual(doc)
    if (i===0) {
      await input.setInputFiles({name:'again.canvas',mimeType:'application/json',buffer:data})
      await expect(page.getByLabel('ファイル名',{exact:true})).toHaveValue('again.canvas')
    }
  }
})

test('recovery warning persists until a backup succeeds', async ({page}) => {
  await page.evaluate(() => {
    const original = Storage.prototype.setItem
    let failures = 2
    Storage.prototype.setItem = function(key,value) {
      if (key === 'grovescope.backup' && failures-- > 0) throw new DOMException('full','QuotaExceededError')
      return original.call(this,key,value)
    }
  })
  await page.locator('nav [title="テキスト"]').click()
  const warning = page.getByText(/復旧用コピーを更新できません/)
  await expect(warning).toBeVisible()
  await page.locator('aside textarea').first().fill('再試行')
  await expect(warning).toBeVisible()
  await page.locator('input[type=file]').first().setInputFiles({
    name:'invalid.canvas', mimeType:'application/json', buffer:Buffer.from([255])
  })
  await expect(page.getByText(/UTF-8/).filter({visible:true}).first()).toBeVisible()
  await expect(warning).toBeVisible()
  await page.getByRole('button',{name:'エラーを閉じる'}).press('Enter')
  await expect(warning).toBeVisible()
  await page.locator('aside textarea').first().fill('復旧可能')
  await expect(warning).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('grovescope.backup'))).toContain('復旧可能')
  await page.reload()
  await page.getByRole('button',{name:'前回を復旧'}).click()
  await expect(page.locator('.react-flow__node')).toContainText('復旧可能')
  await expect(page.locator('.dot[role="status"]')).toHaveAttribute('title','未保存の変更があります')
})

test('cancel recovery without overwriting either version', async ({page}) => {
  const original = JSON.stringify({name:'previous.canvas',doc:{nodes:[],edges:[],vendor:true}})
  await page.evaluate(value => localStorage.setItem('grovescope.backup',value),original)
  await page.reload()
  await page.locator('nav [title="テキスト"]').click()
  await page.locator('#primary').fill('今の編集')
  page.once('dialog', dialog => dialog.dismiss())
  await page.getByRole('button',{name:'前回を復旧'}).click()
  await expect(page.locator('#primary')).toHaveValue('今の編集')
  expect(await page.evaluate(() => localStorage.getItem('grovescope.backup'))).toBe(original)
})

for (const action of ['前回を復旧','復旧データを破棄']) {
  test(action + ' preserves a newer backup and current edits', async ({page}) => {
    const snapshot = (name:string) => JSON.stringify({name,doc:{nodes:[],edges:[]}})
    const newer = snapshot('new.canvas')
    await page.evaluate(value => localStorage.setItem('grovescope.backup',value),snapshot('old.canvas'))
    await page.reload()
    await page.locator('nav [title="テキスト"]').click()
    await page.locator('#primary').fill('今の編集')
    await page.evaluate(value => localStorage.setItem('grovescope.backup',value),newer)
    page.once('dialog', dialog => dialog.accept())
    await page.getByRole('button',{name:action}).click()
    expect(await page.evaluate(() => localStorage.getItem('grovescope.backup'))).toBe(newer)
    await expect(page.locator('#primary')).toHaveValue('今の編集')
    await expect(page.getByText(/復旧データが変更されました/)).toBeVisible()
    await expect(page.getByText(/自動保存停止中/)).toBeVisible()
  })
}

test('two editors opened before typing preserve the first backup', async ({page,context}) => {
  const second = await context.newPage()
  await second.route('http://localhost/', route =>
    route.fulfill({contentType:'text/html',body:readFileSync('dist/index.html')}))
  await second.goto(page.url())
  await second.locator('nav [title="テキスト"]').waitFor()
  const readBackup = () => page.evaluate(() => localStorage.getItem('grovescope.backup'))
  await page.locator('nav [title="テキスト"]').click()
  await page.locator('#primary').fill('先に編集')
  await expect.poll(readBackup).toContain('先に編集')
  const first = await readBackup()
  await second.locator('nav [title="テキスト"]').click()
  await second.locator('#primary').fill('別の編集')
  expect(await readBackup()).toBe(first)
  await expect(second.getByText(/自動保存停止中/)).toBeVisible()
  await expect(second.locator('#primary')).toHaveValue('別の編集')
  second.once('dialog', dialog => dialog.accept())
  await second.getByRole('button',{name:'復旧データを破棄'}).click()
  await expect.poll(readBackup).toContain('別の編集')
  await page.locator('#primary').fill('先の編集を続ける')
  await expect(page.getByText(/自動保存停止中/)).toBeVisible()
  expect(await readBackup()).toContain('別の編集')
})

for (const restore of [true,false]) {
  test('keyboard focus after ' + (restore ? 'restore' : 'discard'), async ({page}) => {
    await page.evaluate(() => localStorage.setItem('grovescope.backup',
      JSON.stringify({name:'before.canvas',doc:{nodes:[],edges:[]}})))
    await page.reload()
    if (restore) {
      await page.locator('input[type=file]').first().setInputFiles({
        name:'bad.canvas', mimeType:'application/json', buffer:Buffer.from([255])
      })
      await expect(page.getByRole('alert')).toContainText('UTF-8')
    } else {
      await page.locator('nav [title="テキスト"]').click()
      await page.locator('#primary').fill('編集を続ける')
      page.once('dialog', dialog => dialog.accept())
    }
    const button = page.getByRole('button',{name:restore ? '前回を復旧' : '復旧データを破棄'})
    await button.focus()
    await button.press('Enter')
    await expect(button).toHaveCount(0)
    await expect(page.locator(restore ? 'main' : '#primary')).toBeFocused()
    if (restore) await expect(page.getByRole('alert')).toHaveCount(0)
    if (!restore) await expect(page.locator('#primary')).toHaveValue('編集を続ける')
  })
}

test('deletion shortcuts respect toolbar focus and still work on the board', async ({page}) => {
  await page.locator('nav [title="テキスト"]').click()
  await page.locator('#primary').fill('残す本文')
  const save = page.getByTitle('保存',{exact:true})
  await save.focus()
  for (const key of ['Delete','Backspace']) {
    await save.press(key)
    await expect(page.locator('#primary')).toHaveValue('残す本文')
  }
  await page.locator('#primary').press('Escape')
  await expect(page.locator('main')).toBeFocused()
  const board = page.locator('main')
  const node = page.locator('.react-flow__node')
  const position = await node.evaluate(el => (el as HTMLElement).style.transform)
  for (const shortcut of [
    {key:'ArrowLeft',altKey:true}, {key:'ArrowRight',altKey:true},
    {key:'Backspace',altKey:true}, {key:'Delete',ctrlKey:true},
    {key:'Backspace',metaKey:true}, {key:'Delete',shiftKey:true},
    {key:'d',ctrlKey:true,shiftKey:true}, {key:'d',metaKey:true,altKey:true},
    {key:'c',ctrlKey:true,shiftKey:true}, {key:'z',ctrlKey:true,altKey:true},
  ]) {
    const allowed = await board.evaluate((el, init) =>
      el.dispatchEvent(new KeyboardEvent('keydown',{...init,bubbles:true,cancelable:true})),shortcut)
    expect(allowed).toBe(true)
    await expect(node).toHaveCount(1)
    expect(await node.evaluate(el => (el as HTMLElement).style.transform)).toBe(position)
  }
  await page.keyboard.press('Delete')
  await expect(node).toHaveCount(0)
})

test('continue editing the selected Markdown passage across expansion', async ({page}) => {
  await page.locator('nav [title="テキスト"]').click()
  const field = page.locator('#primary')
  await field.fill('導入🌱\n仮説と根拠\n結論')
  await field.evaluate((t:HTMLTextAreaElement) => t.setSelectionRange(5,7,'backward'))
  await page.getByRole('button',{name:'拡大編集',exact:true}).last().click()
  const source = page.getByRole('textbox',{name:'Markdown 原文'})
  await expect(source).toBeFocused()
  const range = (t:HTMLTextAreaElement) => [t.selectionStart,t.selectionEnd,t.selectionDirection]
  expect(await source.evaluate(range)).toEqual([5,7,'backward'])
  await page.keyboard.insertText('判断基準')
  await source.press('Control+s')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('導入🌱\n判断基準と根拠\n結論')
  expect((await field.evaluate(range)).slice(0,2)).toEqual([9,9])
})

test('expanding the visible text preserves a separate Markdown body', async ({page}) => {
  const node = {id:'both',type:'text',x:0,y:0,width:250,height:150,
    text:'見出し\r\n原文',grovescope:{body:'独立したメモ\r\n変更しない'}}
  const doc = {nodes:[node],edges:[]}
  await page.locator('input[type=file]').first().setInputFiles({
    name:'both.canvas',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))
  })
  await page.locator('.react-flow__node[data-id="both"]').click()
  await expect(page.locator('#primary')).toHaveValue('見出し\n原文')
  await page.locator('aside').getByRole('button',{name:'拡大編集',exact:true}).last().click()
  const source = page.getByRole('textbox',{name:'Markdown 原文'})
  await expect(source).toHaveValue('見出し\n原文')
  await source.fill('見出し\n改訂')
  await source.press('Control+s')
  await expect(page.locator('#primary')).toHaveValue('見出し\n改訂')
  const pending = page.waitForEvent('download')
  await page.getByTitle('保存',{exact:true}).click()
  node.text = '見出し\r\n改訂'
  expect(JSON.parse(readFileSync(await (await pending).path(),'utf8'))).toEqual(doc)
})

test('keyboard users can continue editing after showing an Explorer entry on the graph', async ({page}) => {
  await page.locator('nav [title="テキスト"]').click()
  await page.locator('#primary').fill('戻って編集する項目')
  await page.getByLabel('ビュー',{exact:true}).selectOption('文書')
  const jump = page.getByRole('button',{name:'グラフで表示',exact:true}).first()
  await jump.focus()
  await jump.press('Enter')
  await expect(page.getByLabel('ビュー',{exact:true})).toHaveValue('グラフ')
  await expect(page.locator('.react-flow__node').filter({hasText:'戻って編集する項目'})).toBeFocused()
  await page.keyboard.press('F2')
  await expect(page.getByRole('textbox',{name:'Markdown 原文'})).toHaveValue('戻って編集する項目')
})

test('return to an expanded group of children in Explorer', async ({page}) => {
  const nodes = Array.from({length:82},(_,i) => ({
    id:String(i),type:'text',text:'項目'+i,x:i*250,y:0,width:220,height:120
  }))
  const edges = nodes.slice(1).map(n => ({
    id:'e'+n.id,fromNode:'0',toNode:n.id,grovescope:{type:'contains'}
  }))
  await page.locator('input[type=file]').first().setInputFiles({
    name:'children.canvas',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({nodes,edges}))
  })
  await page.getByLabel('ビュー',{exact:true}).selectOption('文書')
  const contents = page.getByRole('navigation',{name:'直下の項目'})
  await contents.getByLabel('子ノードの表示').selectOption('タイル')
  await contents.getByText('子をさらに表示').click()
  const last = contents.getByRole('button',{name:'項目81',exact:true})
  await last.press('Enter')
  const article = page.locator('.reader article')
  await expect(article.getByRole('heading',{name:'項目81',exact:true})).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(article.getByRole('button',{name:'グラフで表示'})).toBeFocused()
  await page.locator('.explorer').getByRole('button',{name:'戻る',exact:true}).click()
  await expect(last).toBeInViewport()
  await expect(contents.getByLabel('子ノードの表示')).toHaveValue('タイル')
})

test('a delayed file read cannot carry an editor from the previous Canvas', async ({ page }) => {
  const input = page.locator('input[type=file]').first()
  const file = (name:string, text:string) => ({
    name, mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({nodes:[{id:'shared', type:'text', text, x:0, y:0, width:240, height:140}]})),
  })
  await input.setInputFiles(file('first.canvas', '元の文章'))
  const node = page.locator('.react-flow__node[data-id="shared"]')
  await node.click()
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer
    File.prototype.arrayBuffer = async function () {
      if (this.name === 'next.canvas')
        await new Promise<void>(resolve => { (window as any).finishRead = resolve })
      return read.call(this)
    }
  })
  await input.setInputFiles(file('next.canvas', '別の文章'))
  await page.waitForFunction(() => !!(window as any).finishRead)
  await page.keyboard.press('F2')
  await page.evaluate(() => (window as any).finishRead())
  await expect(page.getByLabel('ファイル名',{exact:true})).toHaveValue('next.canvas')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(node).toContainText('別の文章')
  await node.click()
  await page.keyboard.press('F2')
  await expect(page.getByLabel('Markdown 原文')).toHaveValue('別の文章')
  await page.keyboard.press('Escape')
})

test('invalid UTF-8 cannot silently replace the open Canvas', async ({ page }) => {
  const input = page.locator('input[type=file]').first()
  const open = (name:string, buffer:Buffer) => input.setInputFiles({name, mimeType:'application/json', buffer})
  await open('valid.canvas', Buffer.from('\uFEFF{"vendor":"日本語�"}'))
  const name = page.getByLabel('ファイル名', {exact:true})
  await expect(name).toHaveValue('valid.canvas')
  await open('invalid.canvas', Buffer.concat([Buffer.from('{"vendor":"'), Buffer.from([0xff]), Buffer.from('"}')]))
  await expect(page.getByRole('alert')).toContainText('UTF-8')
  await expect(name).toHaveValue('valid.canvas')
  const pending = page.waitForEvent('download')
  await page.getByTitle('保存', {exact:true}).click()
  expect(JSON.parse(readFileSync(await (await pending).path(), 'utf8'))).toEqual({vendor:'日本語�'})
})

test('cancel expanded editing and resume at the original selection', async ({page}) => {
  await page.locator('nav [title="テキスト"]').click()
  const field = page.locator('#primary')
  await field.fill('前の仮説')
  const expand = page.getByRole('button',{name:'拡大編集',exact:true}).last()
  await field.evaluate((t:HTMLTextAreaElement) => t.setSelectionRange(2,4))
  await expand.click()
  await page.getByRole('textbox',{name:'Markdown 原文'}).press('Escape')
  await expect(field).toBeFocused()
  await expand.click()
  await page.keyboard.insertText('破棄する内容')
  page.once('dialog', d => d.accept())
  await page.getByRole('dialog').getByRole('button',{name:'キャンセル'}).click()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('前の仮説')
  await page.keyboard.insertText('判断')
  await expect(field).toHaveValue('前の判断')
})

test('Markdown line ending conversion is explicit, cancellable and undoable', async ({page}) => {
  const node = {id:'mixed',type:'text',x:0,y:0,width:250,height:150,text:'甲\r\n乙\n丙\r'}
  await page.locator('input[type=file]').first().setInputFiles({
    name:'mixed.canvas',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({nodes:[node]}))
  })
  await page.locator('.react-flow__node[data-id="mixed"]').click()
  const expand = page.getByRole('button',{name:'拡大編集',exact:true}).last()
  const endings = page.getByRole('combobox',{name:'改行形式'})
  await expand.click()
  await expect(endings).toHaveValue('Mixed')
  await endings.selectOption('LF')
  page.once('dialog', d => d.accept())
  await page.getByRole('dialog').getByText('キャンセル').click()
  for (const ending of ['CRLF','LF']) {
    await expand.click()
    await expect(endings).toHaveValue('Mixed')
    await endings.selectOption(ending)
    await page.getByRole('dialog').getByRole('button',{name:'反映'}).click()
    const pending = page.waitForEvent('download')
    await page.getByTitle('保存',{exact:true}).click()
    const saved = JSON.parse(readFileSync(await (await pending).path(),'utf8'))
    expect(saved.nodes[0].text).toBe(['甲','乙','丙',''].join(ending === 'LF' ? '\n' : '\r\n'))
    await page.getByTitle('元に戻す',{exact:true}).click()
    await page.locator('.react-flow__node[data-id="mixed"]').click()
  }
})

test('opening a rounded external identifier keeps the current Canvas intact', async ({page}) => {
  const open = (name:string, value:string) => page.locator('input[type=file]').first().setInputFiles({
    name, mimeType:'application/json', buffer:Buffer.from('{"vendor":{"values":[' + value + ']}}')
  })
  await open('original.canvas', '"9007199254740993",1.00e2,9007199254740991')
  const name = page.getByLabel('ファイル名',{exact:true})
  await expect(name).toHaveValue('original.canvas')
  for (const number of ['9007199254740993','1e400','1e-400','0.1234567890123456789']) {
    await open('lossy.canvas', number)
    await expect(page.getByRole('alert')).toContainText('数値')
    await expect(name).toHaveValue('original.canvas')
  }
  const pending = page.waitForEvent('download')
  await page.getByTitle('保存',{exact:true}).click()
  expect(JSON.parse(readFileSync(await (await pending).path(),'utf8'))).toEqual({
    vendor:{values:['9007199254740993',100,9007199254740991]}
  })
})

test('separate Markdown edits preserve mixed endings between them', async ({page}) => {
  const node = {id:'note',type:'text',x:0,y:0,width:250,height:150,text:'a\r\nb\nc\r\nd'}
  await page.locator('input[type=file]').first().setInputFiles({
    name:'note.canvas',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({nodes:[node]}))
  })
  await page.locator('.react-flow__node[data-id="note"]').click()
  await page.getByRole('button',{name:'拡大編集',exact:true}).last().click()
  const source = page.getByRole('textbox',{name:'Markdown 原文'})
  await source.fill('A\nb\nc\nd')
  await source.fill('A\nb\nc\nd\ne')
  await source.press('Control+s')
  const pending = page.waitForEvent('download')
  await page.getByTitle('保存',{exact:true}).click()
  const saved = JSON.parse(readFileSync(await (await pending).path(),'utf8'))
  expect(saved.nodes[0].text).toBe('A\r\nb\nc\r\nd\ne')
})

test('download a recovered workspace Canvas under its original file name', async ({page}) => {
  const doc = {nodes:[],edges:[],vendor:'復旧'}
  await page.evaluate(value => localStorage.setItem('grovescope.backup',value),
    JSON.stringify({name:'docs/Design.CANVAS',doc}))
  await page.reload()
  await page.getByRole('button',{name:'前回を復旧'}).click()
  const pending = page.waitForEvent('download')
  await page.getByTitle('保存',{exact:true}).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('Design.CANVAS')
  expect(JSON.parse(readFileSync(await file.path(),'utf8'))).toEqual(doc)
})

test('external Markdown links require confirmation of the actual destination', async ({page}) => {
  await page.evaluate(() => {
    window.open = (url, target, features) => {
      document.body.dataset.opened = JSON.stringify([url,target,features])
      return null
    }
  })
  await page.locator('nav [title="テキスト"]').click()
  await page.locator('#primary').fill('[社内資料](https://outside.example/doc)')
  await page.getByRole('button',{name:'拡大編集',exact:true}).last().click()
  const preview = page.getByRole('article',{name:'プレビュー'})
  await expect(preview.locator('a[href]')).toHaveCount(0)
  const link = preview.getByRole('button',{name:/社内資料/})
  const prompts:string[] = []
  page.on('dialog', async dialog => {
    prompts.push(dialog.message())
    if (prompts.length === 1) await dialog.dismiss()
    else await dialog.accept()
  })
  await link.click()
  expect(prompts[0]).toContain('接続先　https://outside.example\n')
  expect(await page.locator('body').getAttribute('data-opened')).toBeNull()
  await link.press('Enter')
  expect(prompts).toHaveLength(2)
  await expect(page.locator('body')).toHaveAttribute('data-opened',
    JSON.stringify(['https://outside.example/doc','_blank','noopener,noreferrer']))
})

test('mobile recovery stays one row until expanded', async ({page}) => {
  const name = 'projects/' + '長い名前'.repeat(18) + '.canvas'
  await page.setViewportSize({width:320,height:640})
  await page.evaluate(value => localStorage.setItem('grovescope.backup',value),
    JSON.stringify({name,doc:{nodes:[],edges:[]}}))
  await page.reload()
  const bar = page.locator('.restore-bar')
  const height = await bar.evaluate(el => el.getBoundingClientRect().height)
  expect(height).toBeLessThanOrEqual(48)
  const toggle = bar.getByRole('button',{name:/復旧候補/})
  await expect(toggle).toHaveAttribute('aria-expanded','false')
  await expect(bar.getByRole('button',{name:'前回を復旧'})).toHaveCount(0)
  await toggle.click()
  await expect(bar.getByText(name,{exact:true})).toBeVisible()
  await expect(bar.getByRole('button',{name:'復旧データを破棄'})).toBeVisible()
  await bar.getByRole('button',{name:'前回を復旧'}).click()
  await expect(page.getByLabel('ファイル名',{exact:true})).toHaveValue(name)
})

test('save shortcuts wait for the composition to finish in both editors', async ({page}) => {
  await page.locator('nav [title="テキスト"]').click()
  const field = page.locator('#primary')
  await field.fill('原文')
  await page.evaluate(() => {
    HTMLAnchorElement.prototype.click = () => { document.body.dataset.downloaded = 'yes' }
  })
  await field.dispatchEvent('compositionstart')
  await field.press('Control+s')
  expect(await page.locator('body').getAttribute('data-downloaded')).toBeNull()
  await field.dispatchEvent('compositionend')
  await page.getByRole('button',{name:'拡大編集',exact:true}).last().click()
  const source = page.getByRole('textbox',{name:'Markdown 原文'})
  await source.fill('変換中')
  await source.dispatchEvent('compositionstart')
  await source.press('Control+s')
  await expect(source).toBeFocused()
  await expect(field).toHaveValue('原文')
  await source.dispatchEvent('compositionend')
  await source.fill('確定')
  await source.press('Control+s')
  await expect(field).toHaveValue('確定')
  await field.press('Control+s')
  await expect(page.locator('body')).toHaveAttribute('data-downloaded','yes')
})

for (const view of ['グラフ','エクスプローラー']) {
  test(view + ' edits a single search hit without losing the query', async ({page}) => {
    const nodes = ['案A','案B'].map((text,i) => ({
      id:String(i),type:'text',text,x:i*260,y:0,width:240,height:150
    }))
    await page.locator('input[type=file]').first().setInputFiles({
      name:'search.canvas',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({nodes,edges:[]}))
    })
    await page.getByLabel('ビュー',{exact:true}).selectOption({label:view})
    const search = page.getByRole('searchbox')
    const source = page.getByRole('textbox',{name:'Markdown 原文'})
    await search.fill('案')
    await search.press('F2')
    await expect(source).toHaveCount(0)
    await search.fill('案B')
    await search.dispatchEvent('keydown',{key:'F2',isComposing:true})
    await search.press('Shift+F2')
    await expect(source).toHaveCount(0)
    await search.press('F2')
    await expect(source).toHaveValue('案B',{timeout:3000})
    await source.fill('案B 追記')
    await page.getByRole('button',{name:'反映',exact:true}).click()
    await expect(search).toBeFocused()
    await expect(search).toHaveValue('案B')
    await search.press('F2')
    await expect(source).toHaveValue('案B 追記')
    await source.press('Escape')
    await expect(search).toBeFocused()
  })
}

test('search F2 resumes after the first match in long Markdown without replacing it', async ({page}) => {
  const prefix = '# 🌱\r\n' + '段落\r\n\r\n'.repeat(120)
  const text = prefix + '対象[A]の続き\r\n対象[A]'
  const nodes = [{id:'note',type:'text',text,x:0,y:0,width:230,height:140}]
  await page.locator('input[type=file]').first().setInputFiles({
    name:'long.canvas',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({nodes,edges:[]}))
  })
  const search = page.getByRole('searchbox')
  await search.fill('対象[a]')
  await search.press('F2')
  const source = page.getByRole('textbox',{name:'Markdown 原文'})
  const pos = (prefix+'対象[A]').replaceAll('\r\n','\n').length
  await expect(source).toBeFocused()
  expect(await source.evaluate((t:HTMLTextAreaElement) => [t.selectionStart,t.selectionEnd])).toEqual([pos,pos])
  await expect.poll(() => source.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
  await page.keyboard.insertText('追記')
  await page.getByRole('button',{name:'反映',exact:true}).click()
  await expect(search).toBeFocused()
  await search.press('F2')
  await expect(source).toHaveValue(text.replace('の続き','追記の続き').replaceAll('\r\n','\n'))
})

test('write the first note directly, undo it and recover the redo', async ({page}) => {
  await page.setViewportSize({width:1280,height:800})
  const first = page.getByRole('textbox',{name:'最初のメモ',exact:true})
  await expect(first).toBeFocused({timeout:3000})
  await expect(page.locator('.react-flow__node')).toHaveCount(0)
  await first.fill('最初')
  await first.dispatchEvent('keydown',{key:'Enter',isComposing:true})
  await expect(first).toBeFocused()
  await page.keyboard.insertText('の一行')
  const backup = () => page.evaluate(() => JSON.parse(localStorage.getItem('grovescope.backup') || '{}').doc?.nodes?.[0]?.text)
  await expect.poll(backup).toBe('最初の一行')
  await first.press('Enter')
  await expect(page.locator('main')).toBeFocused()
  await expect(page.locator('.react-flow__node')).toHaveCount(1)
  await page.keyboard.press('Control+z')
  await expect(page.locator('.react-flow__node')).toHaveCount(0)
  await page.locator('button[title="やり直す"]').click()
  await expect.poll(backup).toBe('最初の一行')
  await page.reload()
  await expect(first).not.toBeFocused()
  await page.getByRole('button',{name:'前回を復旧'}).click()
  await expect(page.locator('.react-flow__node')).toContainText('最初の一行')
})

test('clearing the first line leaves no empty node', async ({page}) => {
  const first = page.getByRole('textbox',{name:'最初のメモ',exact:true})
  await first.fill('消す')
  await first.clear()
  await first.press('Escape')
  await expect(page.locator('.react-flow__node')).toHaveCount(0)
  await expect(first).toHaveValue('')
})
