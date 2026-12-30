import { useLayoutEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, MoreHorizontal } from 'lucide-react'

// Keep dialogs mounted when the disclosure closes. Only its direct commands hide.
export function Commands({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const group = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useLayoutEffect(() => {
    if (!open) return
    function position() {
      const rect = trigger.current?.getBoundingClientRect()
      if (!rect || !group.current) return
      const style = group.current.style
      const above = rect.top > innerHeight - rect.bottom && innerHeight - rect.bottom < 280
      style.setProperty('--command-top', above ? 'auto' : rect.bottom + 4 + 'px')
      style.setProperty('--command-bottom', above ? innerHeight - rect.top + 4 + 'px' : 'auto')
      style.setProperty('--command-height', Math.max(0, (above ? rect.top : innerHeight - rect.bottom) - 10) + 'px')
      style.setProperty('--command-right', Math.max(6, innerWidth - rect.right) + 'px')
    }
    position()
    window.addEventListener('resize', position)
    document.addEventListener('scroll', position, true)
    function outside(e: Event) {
      if (e.target instanceof Node && !group.current?.contains(e.target)) setOpen(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape, true)
    return () => {
      window.removeEventListener('resize', position)
      document.removeEventListener('scroll', position, true)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])
  return (
    <div className="commands" ref={group}>
      <button ref={trigger} aria-expanded={open} aria-controls={id} aria-label={label} title={label}
        onClick={() => setOpen(!open)}>
        <span>{label}</span><ChevronDown /><MoreHorizontal className="compact-more" />
      </button>
      <div id={id} className="command-list" data-open={open} role="group" aria-label={label}
        onClickCapture={(e) => {
          if (!(e.target instanceof Element) || e.target.closest('button')?.parentElement !== e.currentTarget) return
          trigger.current?.focus()
          setOpen(false)
        }}>
        {children}
      </div>
    </div>
  )
}
