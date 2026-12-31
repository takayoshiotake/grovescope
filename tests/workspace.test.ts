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
  for (const n of library.nodes ?? []) for (const link of n.grovescope?.links ?? []) {
    const path = resolveLink('docs/library.canvas', link.file)
    assert.ok(files.some(f => f.name === path))
    assert.ok(read(readFileSync(path, 'utf8')).nodes?.some(t => t.id === link.node))
  }
})

test('reject invalid paths, missing initial canvas and unknown versions', () => {
  for (const folder of ['../bad', '/docs', 'a//b', '.', 'C:/docs', 'docs\\test', 'a/../b'])
    assert.throws(() => workspace(JSON.stringify({ version: 1, folders: [folder] })))
  assert.throws(() => workspace('{"version":2,"folders":["docs"]}'))
  assert.throws(() => order([], { version: 1, folders: ['docs'], defaultCanvas: 'docs/a.canvas' }))
})
