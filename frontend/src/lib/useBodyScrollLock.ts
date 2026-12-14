import { useEffect } from 'react'

let openModalCount = 0
let savedOverflow = ''

/**
 * Locks underlying document scrolling while a modal dialog is open.
 * Reference-counted so nested or overlapping dialogs restore scroll cleanly.
 */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return
    if (openModalCount === 0) {
      savedOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
    }
    openModalCount += 1
    return () => {
      openModalCount = Math.max(0, openModalCount - 1)
      if (openModalCount === 0) {
        document.body.style.overflow = savedOverflow
      }
    }
  }, [locked])
}
