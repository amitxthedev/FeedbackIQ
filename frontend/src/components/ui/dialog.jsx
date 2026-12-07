import * as React from 'react'
import { cn } from '@/lib/utils'

function Dialog({ open, onOpenChange, children }) {
  React.useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onOpenChange?.(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/70" onClick={() => onOpenChange?.(false)} />
      {children}
    </div>
  )
}
function DialogContent({ className, children }) {
  return <div role="dialog" aria-modal="true" className={cn('fixed left-1/2 top-1/2 z-50 grid w-full max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 border border-white/[0.10] bg-[#0D0D0D] p-5 shadow-2xl sm:rounded-xl', className)}>{children}</div>
}
function DialogHeader({ className, ...props }) { return <div className={cn('flex flex-col space-y-1.5 text-left', className)} {...props} /> }
function DialogFooter({ className, ...props }) { return <div className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)} {...props} /> }
function DialogTitle({ className, ...props }) { return <h2 className={cn('text-lg font-semibold leading-none tracking-tight text-white', className)} {...props} /> }
function DialogDescription({ className, ...props }) { return <p className={cn('text-sm text-[#A3A3A3]', className)} {...props} /> }
export { Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription }
