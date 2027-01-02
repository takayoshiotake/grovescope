import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { read, write } from '../src/canvas/document.ts'
import { decodeBackup } from '../src/storage.ts'
import { reparent } from '../src/editing.ts'

test('changing a parent preserves foreign fields and node order across save and reopen', () => {
  const extra = { vendor: { revision: 2, flags: ['a', 'b'] } }
  const base = { x: 0, y: 0, width: 240, height: 140, ...extra }
  const source = {
    ...extra,
    nodes: [
      { ...base, id: 'folder', type: 'group', label: '資料' },
      { ...base, id: 'spec', type: 'file', file: 'assets/spec.pdf' },
      { ...base, id: 'web', type: 'link', url: 'https://example.org' },
      { ...base, id: 'note', type: 'text', text: '# 仕様\n\n本文', grovescope: {
        ...extra, links: [{ file: 'next.canvas', node: 'a', ...extra }],
        task: { status: 'todo', ...extra },
      } },
    ],
    edges: [{ id: 'parent', fromNode: 'folder', toNode: 'note', ...extra,
      grovescope: { type: 'contains', ...extra } }],
    grovescope: { ...extra, views: [{
      ...extra, name: '設計', folds: ['folder'],
      viewport: { x: 0, y: 1, zoom: 1, ...extra },
      area: { center: 'note', depth: 2, relation: 'contains', ...extra },
    }] },
  }
  const doc = read(JSON.stringify(source))
  const next = reparent(doc, 'note', 'spec')
  assert.deepEqual(read(write(doc)), source)
  assert.deepEqual(read(write(next)), {
    ...source, edges: [{ ...source.edges[0], fromNode: 'spec' }],
  })
})

for (const dir of ['brain', 'docs', 'examples']) {
  for (const file of readdirSync(dir).filter(name => name.endsWith('.canvas'))) {
    test(dir + '/' + file + ' survives a round trip with all fields intact', () => {
      const text = readFileSync(dir + '/' + file, 'utf8').replace(/^\uFEFF/, '')
      assert.deepEqual(read(write(read(text))), JSON.parse(text))
    })
  }
}

test('recovery checks original numeric tokens before replacing the backup', () => {
  const backup = (n: string) => '{"name":"note.canvas","doc":{"nodes":[],"edges":[],"vendor":' + n + '}}'
  for (const token of ['9007199254740993', '1e400']) {
    assert.throws(() => decodeBackup(backup(token)), /数値/)
  }
  assert.deepEqual(decodeBackup(backup('1.25e2')), JSON.parse(backup('125')))
})
