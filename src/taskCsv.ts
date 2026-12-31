import { read, type Document } from './canvas/document.ts'
import { analyze, title, type Task } from './work.ts'

const fields = ['assignee', 'start', 'end'] as const
const columns = ['id', 'title', 'depends_on', ...fields]

// Preserve apostrophes through a direct round trip. Spreadsheet apps may
// rewrite text, so identity and dependency cells are checked on import.
function protect(value: string) {
  return /^[\s\p{Cf}\p{Cc}]*[=+\-@＝＋－＠']|^[\t\r\n]/u.test(value) ? "'" + value : value
}

export function taskCsv(doc: Document) {
  const model = analyze(doc)
  const records = [columns]
  for (const n of doc.nodes ?? []) {
    const task = n.grovescope?.task
    if (!task) continue
    records.push([n.id, title(n), JSON.stringify(model.deps.get(n.id)!.map(p => p.id)),
      ...fields.map(key => task[key] ?? '')])
  }
  return '\uFEFF' + records.map(row => row.map(v =>
    '"' + protect(v).replaceAll('"','""') + '"').join(',')).join('\r\n') + '\r\n'
}

// Parse quoted fields before splitting records: a newline can belong to a cell.
function records(source: string) {
  const text = source.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = [], value = '', quoted = false, closed = false
  function invalid(): never { throw Error('CSV の引用符または列数が不正です（' + (rows.length+1) + ' 件目）') }
  function finish() {
    if (row.length >= columns.length) invalid()
    row.push(value)
    value = ''
    closed = false
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') value += c
      else if (text[i+1] === '"') { value += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (c === ',') finish()
    else if (c === '\r' || c === '\n') {
      finish()
      rows.push(row)
      row = []
      if (c === '\r' && text[i+1] === '\n') i++
    } else if (closed) invalid()
    else if (c === '"') {
      if (value) invalid()
      quoted = true
    } else value += c
  }
  if (quoted) invalid()
  if (row.length || value || closed) { finish(); rows.push(row) }
  if (JSON.stringify(rows.shift()) !== JSON.stringify(columns))
    throw Error('列名と順序を確認してください：' + columns.join(','))
  return rows
}

export function previewTasks(doc: Document, source: string) {
  const model = analyze(doc)
  const updates = new Map<string, Task>()
  const changes: { id: string; name: string; field: string; before: string; after: string }[] = []
  for (const row of records(source)) {
    if (row.length !== columns.length || !row[0]) throw Error('ID または列が不足しています')
    const values = row.map(v => v.startsWith("'") && protect(v.slice(1)) === v ? v.slice(1) : v)
    const [id, label, deps] = values
    if (updates.has(id)) throw Error('重複 ID：' + id)
    const n = model.byId.get(id)
    if (!n?.grovescope?.task) throw Error('作業が見つかりません：' + id)
    if (title(n) !== label) throw Error('タイトルが一致しません：' + id)
    if (JSON.stringify(model.deps.get(id)!.map(p => p.id)) !== deps)
      throw Error('依存先が一致しません：' + id)
    const task = { ...n.grovescope.task }
    fields.forEach((field, i) => {
      const before = task[field] ?? ''
      const after = values[i+3]
      if (before === after) return
      changes.push({ id, name:label, field, before, after })
      if (after) task[field] = after
      else delete task[field]
    })
    const previous = n.grovescope.task
    if (task.isMilestone && (previous.start !== task.start || previous.end !== task.end)
        && (!task.start || task.start !== task.end))
      throw Error('節目の開始日と終了日には同じ日付を指定してください：' + id)
    updates.set(id,task)
  }
  for (const n of doc.nodes ?? []) {
    if (n.grovescope?.task && !updates.has(n.id)) throw Error('作業が不足しています：' + n.id)
  }
  const next = { ...doc, nodes: doc.nodes?.map(n => updates.has(n.id)
    ? { ...n, grovescope:{...n.grovescope,task:updates.get(n.id)} } : n) }
  read(JSON.stringify(next))
  return { next, changes }
}
