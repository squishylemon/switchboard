// Small popup menus for the composer: a trigger button, a list of items, optional flyout
// submenus. Arrow keys move between items, Escape closes, and clicking outside dismisses.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight } from 'lucide-react'

const ITEM = '[role^="menuitem"]:not(:disabled)'

/** Items that belong to this menu, not to a submenu inside it. */
function ownItems(menu: HTMLElement): HTMLElement[] {
  return [...menu.querySelectorAll<HTMLElement>(ITEM)].filter((el) => el.closest('[role="menu"]') === menu)
}

function moveFocus(e: KeyboardEvent<HTMLElement>): boolean {
  const menu = e.currentTarget
  if ((e.target as HTMLElement).closest('[role="menu"]') !== menu) return false
  const items = ownItems(menu)
  if (!items.length) return false
  const i = items.indexOf(document.activeElement as HTMLElement)
  let next = -1
  if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % items.length
  else if (e.key === 'ArrowUp') next = i <= 0 ? items.length - 1 : i - 1
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = items.length - 1
  else return false
  e.preventDefault()
  items[next].focus()
  return true
}

function focusInitial(menu: HTMLElement | null) {
  if (!menu) return
  const items = ownItems(menu)
  const checked = items.find((el) => el.getAttribute('aria-checked') === 'true')
  ;(checked ?? items[0])?.focus()
}

/** Menus open upwards. In a low window, move one down so its first items aren't under the top bar. */
function keepBelowTopBar(menu: HTMLElement) {
  const top = (menu.offsetParent?.getBoundingClientRect().top ?? 0) + menu.offsetTop
  const min = (document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0) + 4
  if (top < min) menu.style.marginBottom = `${top - min}px`
}

interface DropdownProps {
  /** The trigger's contents. */
  button: ReactNode
  buttonClass?: string
  buttonTitle?: string
  label: string
  align?: 'left' | 'right'
  /** Called with the key when the menu is open; return true if handled (used for 1–4 shortcuts). */
  onKey?: (key: string, close: () => void) => boolean
  children: (close: () => void) => ReactNode
  disabled?: boolean
}

export function Dropdown({ button, buttonClass = 'chip-btn', buttonTitle, label, align = 'left', onKey, children, disabled }: DropdownProps) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) trigger.current?.focus()
  }

  useLayoutEffect(() => {
    if (!open || !menu.current) return
    keepBelowTopBar(menu.current)
    focusInitial(menu.current)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!anchor.current?.contains(e.target as Node)) close(false)
    }
    const onBlur = () => close(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('blur', onBlur)
    }
  }, [open])

  return (
    <div className="menu-anchor" ref={anchor}>
      <button
        ref={trigger}
        className={buttonClass}
        title={buttonTitle}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        {button}
      </button>
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label={label}
          className={`menu ${align}`}
          onKeyDown={(e) => {
            if (moveFocus(e)) return
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              close()
            } else if (e.key === 'Tab') close(false)
            else if (onKey && !e.ctrlKey && !e.metaKey && !e.altKey && onKey(e.key, () => close())) e.preventDefault()
          }}
        >
          {children(() => close())}
        </div>
      )}
    </div>
  )
}

/**
 * A menu at a point in the window, for a right click. The focus goes into it; whoever opens it gives
 * the focus back in `onClose`.
 */
export function ContextMenu({ x, y, label, onClose, children }: { x: number; y: number; label: string; onClose: () => void; children: ReactNode }) {
  const menu = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useLayoutEffect(() => {
    const el = menu.current!
    const { offsetWidth: w, offsetHeight: h } = el
    const edge = 6
    /** Leaves the line that was clicked on in sight. */
    const gap = 12
    el.style.left = `${Math.max(edge, Math.min(x, window.innerWidth - w - edge))}px`
    // Above the point when there's no room below it.
    el.style.top = `${Math.max(edge, y + gap + h + edge > window.innerHeight ? y - gap - h : y + gap)}px`
    focusInitial(el)
  }, [x, y])

  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) close.current() }
    const away = () => close.current()
    document.addEventListener('mousedown', onDown, true)
    window.addEventListener('blur', away)
    window.addEventListener('resize', away)
    window.addEventListener('wheel', away, { passive: true })
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('blur', away)
      window.removeEventListener('resize', away)
      window.removeEventListener('wheel', away)
    }
  }, [])

  return createPortal(
    <div
      ref={menu}
      role="menu"
      aria-label={label}
      className="menu context"
      // Panels underneath close on a click outside them, and this menu isn't one.
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (moveFocus(e)) return e.stopPropagation()
        // Enter and the space bar press the button. No other key may reach what's behind the menu.
        e.stopPropagation()
        if (e.key === 'Escape' || e.key === 'Tab') {
          e.preventDefault()
          onClose()
        }
      }}
    >
      {children}
    </div>,
    document.body
  )
}

interface ItemProps {
  children: ReactNode
  onSelect: () => void
  /** Radio-style item: shows a check when true. */
  checked?: boolean
  description?: ReactNode
  /** Right-hand hint, such as a shortcut number (hidden when checked). */
  hint?: ReactNode
  icon?: ReactNode
  disabled?: boolean
  title?: string
  /** Stands out from the items around it. */
  strong?: boolean
}

export function MenuItem({ children, onSelect, checked, description, hint, icon, disabled, title, strong }: ItemProps) {
  return (
    <button
      role={checked === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={checked}
      className={`menu-item ${strong ? 'strong' : ''}`}
      onClick={onSelect}
      disabled={disabled}
      title={title}
    >
      {icon}
      <span className="menu-label">
        <span>{children}</span>
        {description && <span className="menu-desc">{description}</span>}
      </span>
      {checked ? <Check size={15} className="menu-check" aria-hidden /> : hint != null ? <span className="menu-hint">{hint}</span> : null}
    </button>
  )
}

export function MenuSeparator() {
  return <div className="menu-sep" role="separator" />
}

export function MenuHeading({ children }: { children: ReactNode }) {
  return <div className="menu-heading" role="presentation">{children}</div>
}

/** An item that opens a flyout to the side (to the right, or left when there's no room). */
export function SubMenu({ label, value, children }: { label: ReactNode; value?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [flip, setFlip] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const sub = useRef<HTMLDivElement>(null)
  const viaKeyboard = useRef(false)

  useLayoutEffect(() => {
    if (!open) return
    const r = wrap.current?.getBoundingClientRect()
    const w = sub.current?.offsetWidth ?? 240
    setFlip(!!r && r.right + w + 12 > window.innerWidth)
    if (sub.current) keepBelowTopBar(sub.current)
    if (viaKeyboard.current) focusInitial(sub.current)
  }, [open])

  const openWith = (keyboard: boolean) => {
    viaKeyboard.current = keyboard
    setOpen(true)
  }

  return (
    <div className="menu-sub" ref={wrap} onMouseEnter={() => openWith(false)} onMouseLeave={() => setOpen(false)}>
      <button
        ref={btn}
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open}
        className="menu-item"
        onClick={() => (open ? setOpen(false) : openWith(true))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            if (open) focusInitial(sub.current)
            else openWith(true)
          }
        }}
      >
        <span className="menu-label">
          <span>{label}</span>
        </span>
        {value != null && <span className="menu-value">{value}</span>}
        <ChevronRight size={15} aria-hidden />
      </button>
      {open && (
        <div
          ref={sub}
          role="menu"
          className={`menu submenu ${flip ? 'flip' : ''}`}
          onKeyDown={(e) => {
            if (moveFocus(e)) return
            if (e.key === 'ArrowLeft' || e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              setOpen(false)
              btn.current?.focus()
            }
          }}
        >
          <div className="menu-scroll">{children}</div>
        </div>
      )}
    </div>
  )
}
