import { workspace, order, type Workspace } from './workspace.ts'
import { read, write } from './canvas/document.ts'
import type { Layer } from './Layers'
export type Dir = FileSystemDirectoryHandle & {
  values(): AsyncIterableIterator<FileSystemHandle>
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>
}
export type Disk = { dir: Dir; source: string }
export type Assets = Map<string, File>
export const getPicker = () =>
  (
    globalThis as typeof globalThis & {
      showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<Dir>
    }
  ).showDirectoryPicker
// File.text() would make malformed bytes indistinguishable from a literal U+FFFD.
export async function canvasSource(file: File) {
  const bytes = await file.arrayBuffer()
  try {
    // Keep the BOM for the external-change check. read() consumes it when parsing.
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw Error(file.name + ' を UTF-8 として読み込めません。')
  }
}

export async function loadDisk(root: Dir) {
  let config: Workspace | undefined
  for await (const item of root.values()) {
    if (item.name !== '.grovescope' || item.kind !== 'directory') continue
    for await (const file of (item as Dir).values()) {
      if (file.name === 'workspace.json' && file.kind === 'file')
        config = workspace(await (await (file as FileSystemFileHandle).getFile()).text())
    }
  }
  const layers: Layer[] = [],
    errors: string[] = [],
    assets: Assets = new Map()
  for (const folder of config?.folders ?? ['']) {
    let dir = root
    if (folder) for (const part of folder.split('/')) dir = await dir.getDirectoryHandle(part) as Dir
    const base = folder ? folder + '/' : ''
    for await (const entry of dir.values()) {
      if (entry.kind === 'file' && /\.md$/i.test(entry.name)) {
        try {
          assets.set(base + entry.name, await (entry as FileSystemFileHandle).getFile())
        } catch {
          errors.push(base + entry.name)
        }
      }
      if (entry.kind === 'directory' && entry.name === 'assets') {
        for await (const item of (entry as Dir).values())
          if (item.kind === 'file') {
            try {
              assets.set(base + 'assets/' + item.name, await (item as FileSystemFileHandle).getFile())
            } catch {
              errors.push(item.name)
            }
          }
      }
      if (entry.kind !== 'file' || !/[.]canvas$/i.test(entry.name)) continue
      try {
        const source = await canvasSource(await (entry as FileSystemFileHandle).getFile())
        const doc = read(source)
        layers.push({ doc, saved: doc, name: base + entry.name, opacity: 0, disk: { dir, source } })
      } catch {
        errors.push(base + entry.name)
      }
    }
  }
  order(layers, config)
  if (config && !layers.length) throw Error('指定フォルダに開ける Canvas がありません')
  return { layers, errors, assets }
}
async function permit(dir: Dir) {
  if ((await dir.requestPermission({ mode: 'readwrite' })) !== 'granted')
    throw Error('書き込み権限がありません')
}
async function put(handle: FileSystemFileHandle, data: string | File, expected: string | null) {
  const stream = await handle.createWritable({
    mode: 'exclusive',
  } as FileSystemCreateWritableOptions)
  try {
    const file = await handle.getFile()
    if (expected === null ? file.size !== 0 : (await canvasSource(file)) !== expected)
      throw Error('外部で変更されています。上書きを中止しました。コピーを保存してください。')
    await stream.write(data)
    await stream.close()
  } catch (e) {
    await stream.abort().catch(() => {})
    throw e
  }
}
export async function overwrite(disk: Disk, name: string, source: string) {
  await permit(disk.dir)
  const handle = await disk.dir.getFileHandle(name)
  await put(handle, source, disk.source)
  disk.source = source
}
async function create(dir: FileSystemDirectoryHandle, name: string, data: File | string) {
  try {
    await dir.getFileHandle(name)
    throw Error('同名のファイルがあります')
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e
  }
  const handle = await dir.getFileHandle(name, { create: true })
  await put(handle, data, null)
}
export async function createCanvas(dir: Dir, base: string): Promise<Layer> {
  if (!base.trim() || /[\\/]/.test(base)) throw Error('ファイル名を入力してください')
  const name = base.trim().replace(/[.]canvas$/i, '') + '.canvas'
  const doc = { nodes: [], edges: [] },
    source = write(doc)
  await permit(dir)
  await create(dir, name, source)
  return { name, doc, saved: doc, opacity: 0, disk: { dir, source } }
}
export async function attach(dir: Dir, file: File) {
  await permit(dir)
  const folder = await dir.getDirectoryHandle('assets', { create: true })
  const name = crypto.randomUUID() + '-' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100)
  await create(folder, name, file)
  return 'assets/' + name
}
