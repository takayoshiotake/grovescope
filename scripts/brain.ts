import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { resolve } from 'node:path'
import { evidence } from '../src/evidence.ts'
import { workspace, configPath } from '../src/workspace.ts'
import { read } from '../src/canvas/document.ts'
import { knowledge } from '../src/knowledge.ts'
import { title } from '../src/work.ts'

const args = process.argv.slice(2)
if (args[0] === '--workspace') {
  const query = args.slice(1).join(' ').trim()
  if (!query) throw Error('検索する ID または語句を指定してください')
  const config = workspace(readFileSync(configPath, 'utf8'))
  const maps = new Map()
  for (const dir of config.folders) {
    let current = process.cwd()
    for (const part of dir.split('/')) {
      current = resolve(current, part)
      if (lstatSync(current).isSymbolicLink()) throw Error('リンク先のフォルダは対象外です')
    }
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.canvas$/i.test(entry.name)) continue
      const path = dir + '/' + entry.name
      maps.set(path, read(readFileSync(path, 'utf8')))
    }
  }
  console.log(JSON.stringify(evidence(maps, query), null, 2))
} else {
  const doc = read(readFileSync(new URL('../brain/brain.canvas', import.meta.url), 'utf8'))
  const query = process.argv.slice(2).join(' ').trim()
  const result = knowledge(doc, query)
  const output = query ? result : result.matches.map(node => ({
    id: node.id, title: title(node), tags: node.grovescope?.tags ?? [],
  }))
  console.log(JSON.stringify(output, null, 2))
}
