import { readFileSync } from 'node:fs'
import { read } from '../src/canvas/document.ts'
import { knowledge } from '../src/knowledge.ts'
import { title } from '../src/work.ts'

const doc = read(readFileSync(new URL('../brain/brain.canvas', import.meta.url), 'utf8'))
const query = process.argv.slice(2).join(' ').trim()
const result = knowledge(doc, query)
const output = query ? result : result.matches.map(node => ({
  id: node.id, title: title(node), tags: node.grovescope?.tags ?? [],
}))
console.log(JSON.stringify(output, null, 2))
