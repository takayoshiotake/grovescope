import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { Assets, Dir } from './disk'
export const Files = createContext<{
  assets: Assets
  dir?: Dir
  add: (path: string, file: File) => void
}>({ assets: new Map(), add: () => {} })
export function Asset({
  path,
  children,
  image = false,
}: {
  path?: string
  children: ReactNode
  image?: boolean
}) {
  const { assets } = useContext(Files)
  let file: File | undefined
  try {
    file = assets.get(decodeURIComponent(path ?? '').replace(/^\.\//, ''))
  } catch {}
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
  if (!url || !file) return <span>{children}</span>
  if (image && /^image\/(png|jpeg|gif|webp|avif)$/i.test(file.type))
    return <img loading="lazy" style={{ maxWidth: '100%' }} src={url} alt={String(children)} />
  return (
    <a className="nodrag" download={file.name} href={url}>
      {children}
    </a>
  )
}
