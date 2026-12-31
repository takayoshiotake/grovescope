import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { workspace, order, resolveLink, configPath } from '../src/workspace.ts'
import { read } from '../src/canvas/document.ts'

test('project workspace covers every docs Markdown file and resolves links', () => {
  const config = workspace(readFileSync(configPath, 'utf8'))
  assert.deepEqual(config.folders, ['docs', 'brain'])
  const files = config.folders.flatMap(dir => readdirSync(dir)
    .filter(name => name.endsWith('.canvas')).map(name => ({ name: dir + '/' + name })))
  order(files, config)
  assert.equal(files[0].name, 'docs/grovescope-history.canvas')
  const library = read(readFileSync('docs/library.canvas', 'utf8'))
  const refs = library.nodes?.filter(n => n.type === 'file').map(n => n.file).sort()
  assert.deepEqual(refs, readdirSync('docs').filter(f => f.endsWith('.md')).sort())
  for (const source of files) {
    const map = read(readFileSync(source.name, 'utf8'))
    for (const n of map.nodes ?? []) for (const link of n.grovescope?.links ?? []) {
    const path = resolveLink(source.name, link.file)
    assert.ok(files.some(f => f.name === path))
    assert.ok(read(readFileSync(path, 'utf8')).nodes?.some(t => t.id === link.node))
    }
  }
})

test('reject invalid paths, missing initial canvas and unknown versions', () => {
  for (const folder of ['../bad', '/docs', 'a//b', '.', 'C:/docs', 'docs\\test', 'a/../b'])
    assert.throws(() => workspace(JSON.stringify({ version: 1, folders: [folder] })))
  assert.throws(() => workspace('{"version":2,"folders":["docs"]}'))
  assert.throws(() => order([], { version: 1, folders: ['docs'], defaultCanvas: 'docs/a.canvas' }))
})

test('direct disk imports and writes stay inside the selected subfolder', async () => {
  const { loadDisk, overwrite } = await import('../src/disk.ts')
  const writes: string[] = []
  function folder(path: string, files: Record<string,string>, children: any[] = []): any {
    const handles = Object.entries(files).map(([name, text]) => ({
      name, kind: 'file', getFile: async () => new File([text], name),
      createWritable: async () => ({
        write: async () => writes.push(path + '/' + name),
        close: async () => {}, abort: async () => {},
      }),
    }))
    return {
      name: path, kind: 'directory', requestPermission: async () => 'granted',
      async *values() { yield* handles; yield* children },
      getFileHandle: async (name: string) => handles.find(f => f.name === name),
      getDirectoryHandle: async (name: string) => children.find(f => f.name === name),
    }
  }
  const root = folder('root', { 'extra.canvas': '{}' }, [
    folder('.grovescope', { 'workspace.json': '{"version":1,"folders":["docs","brain"],"defaultCanvas":"docs/a.canvas"}' }),
    folder('brain', { 'a.canvas': '{}', 'intro.md': 'brain' }),
    folder('docs', { 'a.canvas': '{}', 'intro.md': 'docs' }),
  ])
  const { layers, assets } = await loadDisk(root)
  assert.deepEqual(layers.map(l => l.name), ['docs/a.canvas', 'brain/a.canvas'])
  assert.equal(await assets.get('docs/intro.md')?.text(), 'docs')
  await overwrite(layers[0].disk!, 'a.canvas', '{"nodes":[]}')
  assert.deepEqual(writes, ['docs/a.canvas'])
})
