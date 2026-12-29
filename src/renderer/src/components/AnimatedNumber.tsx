import { useLayoutEffect, useRef } from 'react'
import { useFormats } from '../state'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A number that counts up to its new value instead of jumping. It writes the text itself on each
 * frame, so counting never re-renders React. It starts at the first value it's given: use a `key`
 * to show a different number without counting from the old one.
 */
export function AnimatedNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const el = useRef<HTMLSpanElement>(null)
  const shown = useRef(value)
  const fmt = useRef(format)
  fmt.current = format
  const written = useFormats()

  useLayoutEffect(() => {
    const node = el.current!
    const from = shown.current
    const put = (n: number) => {
      shown.current = n
      const text = fmt.current(Math.round(n))
      if (node.textContent !== text) node.textContent = text
    }
    if (value <= from || reduced()) {
      put(value)
      return
    }
    // Longer for bigger jumps, but always quick.
    const duration = Math.min(1600, 500 + 220 * Math.log10(1 + value - from))
    let start = 0
    let frame = requestAnimationFrame(function tick(now) {
      start ||= now
      const t = Math.min(1, (now - start) / duration)
      // Ease in and out, so it spins up quickly and settles.
      const eased = t < 0.25 ? 3.2 * t * t : 1 - 0.8 * Math.pow((1 - t) / 0.75, 3)
      put(t === 1 ? value : from + (value - from) * eased)
      if (t < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [value, written])

  return <span ref={el} className="animated-number" />
}
