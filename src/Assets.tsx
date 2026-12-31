import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Assets, Dir } from './disk'
export const SourceFolder = createContext<string | undefined>(undefined)
export const Files = createContext<{
  base?: string
  view?: (key: string) => void
  assets: Assets
  dir?: Dir
  add: (path: string, file: File) => void
}>({ assets: new Map(), add: () => {} })
export function assetKey(folder: string, path = '') {
  try {
    return folder + decodeURIComponent(path.split(/[?#]/)[0]).replace(/^\.\//, '')
  } catch { return '' }
}

export function Asset({
  path,
  children,
  image = false,
}: {
  path?: string
  children: ReactNode
  image?: boolean
}) {
  const { assets, base, view } = useContext(Files)
  const folder = useContext(SourceFolder) ?? base ?? ''
  const key = assetKey(folder, path)
  const file = assets.get(key)
  const [url, set] = useState('')
  useEffect(() => {
    if (!file) {
      set('')
      return
    }
    const u = URL.createObjectURL(file)
    set(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  if (!image && file && view && /\.md$/i.test(key))
    return <button className="md-link nodrag nopan" onClick={e => {
      e.stopPropagation()
      view(key)
    }}>{children}</button>
  if (!image && path && /^https:\/\//i.test(path))
    return <a className="nodrag" href={path} target="_blank" rel="noopener noreferrer"
      title={path} onClick={e => e.stopPropagation()}>{children} ↗</a>
  if (!url || !file) return <span>{children}</span>
  if (image && /^image\/(png|jpeg|gif|webp|avif)$/i.test(file.type))
    return <img loading="lazy" style={{ maxWidth: '100%' }} src={url} alt={String(children)} />
  return (
    <a className="nodrag" download={file.name} href={url}>
      {children}
    </a>
  )
}
