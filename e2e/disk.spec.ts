import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
test('direct save, attachments and external changes', async ({ page: p }) => {
  await openDisk(p)
  await p.locator('nav [title="テキスト"]').click()
  await p.getByText('拡大編集', { exact: true }).last().click()
  const dialog = p.getByRole('dialog', { name: 'Markdown' })
  const source = dialog.locator('textarea')
  await source.fill('残す本文')
  await source.selectText()
  await dialog.getByRole('button', { name: 'プレビュー', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '添付' })).toBeDisabled()
  await dialog.getByRole('button', { name: '分割', exact: true }).click()
  await expect(source).toHaveValue('残す本文')
  await source.press('End')
  const chooser = p.waitForEvent('filechooser')
  await p.getByText('添付', { exact: true }).click()
  await (
    await chooser
  ).setFiles({
    name: 'a.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    ),
  })
  await expect(p.locator('dialog article img')).toBeVisible()
  await p.getByText('反映', { exact: true }).click()
  await p.getByTitle('保存', { exact: true }).click()
  const status = p.locator('.dot[role="status"]')
  await expect(status).toHaveAttribute('title', '変更なし')
  const content = () =>
    p.evaluate(async () => {
      const dir = await navigator.storage.getDirectory()
      const handle = await dir.getFileHandle('demo.canvas')
      return (await handle.getFile()).text()
    })
  expect(await content()).toContain('残す本文![a.png](assets/')
  await p.getByTitle('ワークスペース').click()
  await p.getByText('読み書きで開く', { exact: true }).click()
  await expect(p.getByText('新規 Canvas を追加')).toBeVisible()
  await p.getByLabel(/自動保存/).check()
  await p.keyboard.press('Escape')
  await expect(p.locator('.react-flow__node img').first()).toBeVisible()
  await p.locator('nav [title="テキスト"]').click()
  await expect(status).toHaveAttribute('title', '変更なし', { timeout: 8000 })
  expect(JSON.parse(await content()).nodes).toHaveLength(2)
  await p.evaluate(async () => {
    const s = await (
      await (await navigator.storage.getDirectory()).getFileHandle('demo.canvas')
    ).createWritable()
    await s.write('{"external":true}')
    await s.close()
  })
  await p.getByTitle('保存', { exact: true }).click()
  await expect(p.getByText(/外部で変更されています/)).toBeVisible()
  expect(await content()).toBe('{"external":true}')
})

async function openDisk(p: import('@playwright/test').Page) {
  await p.route('http://localhost/', (route) =>
    route.fulfill({ contentType: 'text/html', body: readFileSync('dist/index.html') }),
  )
  await p.goto('http://localhost/')
  await p.evaluate(async () => {
    const dir = await navigator.storage.getDirectory()
    Object.assign(dir, { requestPermission: async () => 'granted' })
    Object.assign(window, { showDirectoryPicker: async () => dir })
    await (
      await dir.getFileHandle('demo.canvas', { create: true })
    )
      .createWritable()
      .then(async (s) => {
        await s.write('{}')
        await s.close()
      })
  })
  await p.getByTitle('ワークスペース').click()
  await p.getByText('読み書きで開く', { exact: true }).click()
  await expect(p.getByText('新規 Canvas を追加')).toBeVisible()
  await p.keyboard.press('Escape')
}

test('denial, cancellation and write failure keep edits for a single retry', async ({page:p}) => {
  await openDisk(p)
  await p.locator('nav [title="テキスト"]').click()
  await p.locator('aside textarea').first().fill('変更を保持')
  const save = p.getByTitle('保存',{exact:true})
  const status = p.locator('.dot[role="status"]')
  const content = () => p.evaluate(async () => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle('demo.canvas')
    return (await handle.getFile()).text()
  })
  await p.evaluate(async () => {
    const dir = await (window as any).showDirectoryPicker()
    let tries = 0
    dir.requestPermission = async () => {
      if (++tries === 1) return 'denied'
      if (tries === 2) throw new DOMException('cancel','AbortError')
      return 'granted'
    }
    const proto = FileSystemWritableFileStream.prototype
    const write = proto.write
    proto.write = async () => {
      proto.write = write
      throw new DOMException('容量不足','QuotaExceededError')
    }
  })
  for (const reason of ['書き込み権限','キャンセル','容量不足']) {
    await save.click()
    await expect(p.getByRole('alert')).toContainText(reason)
    await expect(status).toHaveAttribute('title','未保存の変更があります')
    expect(await content()).toBe('{}')
  }
  await p.evaluate(async () => {
    const dir = await (window as any).showDirectoryPicker()
    dir.requestPermission = () => new Promise(resolve => {
      (window as any).finishSave = () => resolve('granted')
    })
  })
  const field = p.locator('aside textarea').first()
  await field.focus()
  await field.evaluate((el:HTMLTextAreaElement) => el.setSelectionRange(2,3))
  await p.keyboard.press('Control+s')
  await expect(p.locator('.shell')).toHaveAttribute('inert','')
  expect(await p.evaluate(() => {
    const blocked = !window.dispatchEvent(new KeyboardEvent('keydown',{key:'s',ctrlKey:true,cancelable:true}))
    ;(window as any).finishSave()
    return blocked
  })).toBe(true)
  await expect(status).toHaveAttribute('title','変更なし')
  expect(JSON.parse(await content()).nodes[0].text).toBe('変更を保持')
  await expect(p.getByRole('alert')).toHaveCount(0)
  await expect(field).toBeFocused()
  await p.keyboard.insertText('後も')
  await expect(field).toHaveValue('変更後も保持')
  await expect(status).toHaveAttribute('title','未保存の変更があります')
})

test('autosave waits for Japanese composition to finish', async ({ page }) => {
  await page.clock.install()
  await openDisk(page)
  await page.getByTitle('ワークスペース').click()
  await page.getByLabel(/自動保存/).check()
  await page.keyboard.press('Escape')
  await page.locator('nav [title="テキスト"]').click()
  const field = page.locator('aside textarea').first()
  await field.fill('本文')
  await field.press('End')
  const ime = await page.context().newCDPSession(page)
  await ime.send('Input.imeSetComposition', { text: 'へんかん', selectionStart: 4, selectionEnd: 4 })
  await expect(field).toHaveValue('本文へんかん')
  const content = () => page.evaluate(async () => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle('demo.canvas')
    return (await handle.getFile()).text()
  })
  await page.clock.runFor(2500)
  await expect(page.locator('.shell')).not.toHaveAttribute('inert', '')
  expect(await content()).toBe('{}')
  await expect(field).toBeFocused()
  await ime.send('Input.insertText', { text: '変換' })
  await expect(field).toHaveValue('本文変換')
  await page.clock.runFor(2500)
  await expect(page.locator('.dot[role="status"]')).toHaveAttribute('title', '変更なし')
  expect(JSON.parse(await content()).nodes[0].text).toBe('本文変換')
})

test('pending recovery pauses automatic overwrites until the candidate is resolved', async ({ page }) => {
  await page.clock.install()
  await openDisk(page)
  await page.getByTitle('ワークスペース').click()
  await page.getByLabel(/自動保存/).check()
  await page.keyboard.press('Escape')
  const previous = JSON.stringify({ name: 'other.canvas', doc: { vendor: true } })
  await page.evaluate(async data => {
    localStorage.setItem('grovescope.backup', data)
    const dir = await (window as any).showDirectoryPicker()
    dir.requestPermission = async () => {
      document.body.dataset.writeRequested = 'yes'
      return 'granted'
    }
  }, previous)
  await page.locator('nav [title="テキスト"]').click()
  const field = page.locator('aside textarea').first()
  await field.fill('今の編集')
  await expect(page.getByText(/自動保存停止中/)).toBeVisible()
  const content = () => page.evaluate(async () => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle('demo.canvas')
    return (await handle.getFile()).text()
  })
  await page.clock.runFor(4500)
  expect(await page.locator('body').getAttribute('data-write-requested')).toBeNull()
  expect(await content()).toBe('{}')
  expect(await page.evaluate(() => localStorage.getItem('grovescope.backup'))).toBe(previous)
  await expect(field).toHaveValue('今の編集')
  const status = page.locator('.dot[role="status"]')
  await expect(status).toHaveAttribute('title', '未保存の変更があります')
  const pending = page.waitForEvent('dialog')
  const discard = page.getByRole('button', { name: '復旧データを破棄' }).click()
  const confirmation = await pending
  const message = confirmation.message()
  await confirmation.accept()
  await discard
  expect(message).toContain('自動保存を再開')
  await page.clock.runFor(2500)
  await expect(status).toHaveAttribute('title', '変更なし')
  expect(JSON.parse(await content()).nodes[0].text).toBe('今の編集')
})

test('an external invalid byte cannot pass the direct save comparison', async ({ page }) => {
  await openDisk(page)
  const write = (invalid:boolean) => page.evaluate(async broken => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle('demo.canvas')
    const stream = await handle.createWritable()
    await stream.write(new Blob(['{"vendor":"', broken ? new Uint8Array([255]) : '�', '"}']))
    await stream.close()
  }, invalid)
  await write(false)
  await page.getByTitle('ワークスペース').click()
  await page.getByText('読み書きで開く', {exact:true}).click()
  await expect(page.getByText('読み込み中…', {exact:true})).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.locator('nav [title="テキスト"]').click()
  await page.locator('#primary').fill('残す編集')
  await write(true)
  await page.getByTitle('保存', {exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('UTF-8')
  await expect(page.locator('#primary')).toHaveValue('残す編集')
  await expect(page.locator('.dot[role="status"]')).toHaveAttribute('title', '未保存の変更があります')
  const bytes = await page.evaluate(async () => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle('demo.canvas')
    return Array.from(new Uint8Array(await (await handle.getFile()).arrayBuffer()))
  })
  expect(Buffer.from(bytes)).toEqual(Buffer.concat([Buffer.from('{"vendor":"'), Buffer.from([255]), Buffer.from('"}')]))
})
