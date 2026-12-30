import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
test('direct save, attachments and external changes', async ({ page: p }) => {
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
  await p.locator('nav [title="テキスト"]').click()
  await p.getByText('拡大編集', { exact: true }).last().click()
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
  expect(await content()).toContain('assets/')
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
