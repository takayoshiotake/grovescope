export const configPath = '.grovescope/workspace.json'
export type Workspace = { version: 1; folders: string[]; defaultCanvas?: string }

export function prefix(path: string) {
  return path.slice(0, path.lastIndexOf('/') + 1)
}
export function safePart(part: unknown): part is string {
  return typeof part === 'string' && !!part.trim() && part !== '.' && part !== '..' &&
    !/[\\/\x00-\x1f:]/.test(part)
}
// Never use a replacement character to select a folder or a default Canvas.
export async function readWorkspace(manifest: Blob): Promise<Workspace> {
  const bytes = await manifest.arrayBuffer()
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw Error(configPath + ' を UTF-8 として読み込めません。')
  }
  return workspace(text)
}

export function workspace(text: string): Workspace {
  try {
    const config = JSON.parse(text)
    const { folders, defaultCanvas } = config
    if (config.version !== 1 || !Array.isArray(folders) || !folders.length ||
        folders.length > 40 || new Set(folders).size !== folders.length ||
        !folders.every(f => typeof f === 'string' && f.split('/').every(safePart)))
      throw Error()
    if (defaultCanvas !== undefined && (typeof defaultCanvas !== 'string' ||
        !defaultCanvas.split('/').every(safePart) || !/\.canvas$/i.test(defaultCanvas) ||
        !folders.includes(prefix(defaultCanvas).slice(0, -1)))) throw Error()
    return { version: 1, folders, defaultCanvas }
  } catch {
    throw Error(configPath + ' の形式、相対パス、version を確認してください')
  }
}
export function order<T extends { name: string }>(layers: T[], config?: Workspace) {
  const first = config?.defaultCanvas
  if (first && !layers.some(l => l.name === first))
    throw Error('初期 Canvas を開けません：' + first)
  layers.sort((a, b) => Number(b.name === first) - Number(a.name === first) ||
    a.name.localeCompare(b.name, 'ja', { numeric: true }))
}
export function resolveLink(source: string, target: string) {
  return target.includes('/') ? target : prefix(source) + target
}
