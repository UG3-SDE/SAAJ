import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useBodyScrollLock } from '../lib/useBodyScrollLock'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function getOrCreateModalRoot(): HTMLElement {
  let root = document.getElementById('ukh-modal-root')
  if (!root) {
    root = document.createElement('div')
    root.id = 'ukh-modal-root'
    document.body.appendChild(root)
  }
  return root
}

function getVisibleFocusable(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (el.closest('[hidden], [aria-hidden="true"]')) return false
    const style = window.getComputedStyle(el)
    return style.display !== 'none' && style.visibility !== 'hidden'
  })
}

/**
 * Shared accessible modal behavior:
 * - Saves previously focused element on open and restores focus on close
 * - Moves focus to initialFocusRef or the first focusable control inside containerRef
 * - Traps Tab / Shift+Tab inside containerRef
 * - Closes on Escape (unless handleEscape is false)
 * - Locks underlying document scroll while open
 */
export function useModalAccessibility({
  open,
  onClose,
  containerRef,
  initialFocusRef,
  handleEscape = true,
  lockScroll = true,
}: {
  open: boolean
  onClose: () => void
  containerRef: RefObject<HTMLElement | null>
  initialFocusRef?: RefObject<HTMLElement | null>
  handleEscape?: boolean
  lockScroll?: boolean
}) {
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useBodyScrollLock(open && lockScroll)

  useEffect(() => {
    if (!open) return
    previousFocusRef.current = document.activeElement as HTMLElement | null

    const focusInitial = () => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus()
        return
      }
      if (!containerRef.current) return
      const focusable = getVisibleFocusable(containerRef.current)
      if (focusable.length > 0) {
        focusable[0].focus()
      } else {
        containerRef.current.focus()
      }
    }

    focusInitial()
    const rafId = window.requestAnimationFrame(() => {
      if (
        containerRef.current &&
        !containerRef.current.contains(document.activeElement)
      ) {
        focusInitial()
      }
    })

    function onKeyDown(e: KeyboardEvent) {
      if (handleEscape && e.key === 'Escape') {
        e.preventDefault()
        onCloseRef.current()
        return
      }
      if (e.key === 'Tab' && containerRef.current) {
        const focusable = getVisibleFocusable(containerRef.current)
        if (focusable.length === 0) {
          e.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const active = document.activeElement as HTMLElement | null
        if (!active || !containerRef.current.contains(active)) {
          e.preventDefault()
          ;(e.shiftKey ? last : first).focus()
        } else if (e.shiftKey && active === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('keydown', onKeyDown)
      const prev = previousFocusRef.current
      previousFocusRef.current = null
      if (prev && prev.isConnected) {
        prev.focus()
      }
    }
  }, [open, containerRef, initialFocusRef, handleEscape])
}

/**
 * Renders overlay content at document.body (#ukh-modal-root) so ancestors with
 * `backdrop-filter`, `transform`, or local `z-index` stacking contexts never trap
 * or clip `position: fixed` modals.
 */
export default function ModalPortal({
  open,
  children,
}: {
  open: boolean
  children: ReactNode
}) {
  if (!open || typeof document === 'undefined') return null
  return createPortal(children, getOrCreateModalRoot())
}
