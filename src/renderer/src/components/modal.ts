// Where the keyboard is while a window lies over the app.
import { useEffect, useRef, type RefObject } from 'react'

/**
 * For a window over the app: the focus goes into it, everything behind it is out of reach while it's
 * open, and afterwards the focus is back where it was. What asks for permission stays in reach.
 */
export function useModal(box: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const behind = document.querySelectorAll<HTMLElement>('.app > .sidebar, .app > .workspace')
    behind.forEach((e) => { e.inert = true })
    if (!box.current?.contains(before)) box.current?.focus()
    return () => {
      behind.forEach((e) => { e.inert = false })
      before?.focus?.()
    }
  }, [])
}

/**
 * When what had the focus in `box` goes away, the focus goes on in `page`: to what's marked `data-home`
 * there, or else to `page` itself. Without this it's back at the top of the app, and Escape does nothing.
 */
export function useHome(box: RefObject<HTMLElement | null>, page: () => HTMLElement | null | undefined): void {
  const now = useRef(page)
  now.current = page
  useEffect(() => {
    const el = box.current!
    /** Whether the user was last in here. */
    let here = el.contains(document.activeElement)
    /** Nothing marked was there yet: it may still be loading. */
    let looking = false
    const seen = new MutationObserver(() => {
      const at = document.activeElement
      const to = now.current()
      if (!here || !to || (at !== document.body && !(looking && at === to))) return
      const home = [...to.querySelectorAll<HTMLElement>('[data-home]')].find((e) => e.checkVisibility() && !(e as HTMLButtonElement).disabled)
      looking = !home
      if (home || at !== to) (home ?? to).focus({ preventScroll: !home })
    })
    const moved = (e: Event) => { here = el.contains(e.target as Node); if (e.type !== 'focusin') looking = false }
    const events = ['focusin', 'pointerdown', 'keydown'] as const
    seen.observe(el, { childList: true, subtree: true })
    // A key with the focus nowhere says nothing about where the user is.
    const on = (e: Event) => { if (e.target !== document.body || e.type === 'pointerdown') moved(e) }
    events.forEach((t) => document.addEventListener(t, on, true))
    return () => { seen.disconnect(); events.forEach((t) => document.removeEventListener(t, on, true)) }
  }, [])
}
