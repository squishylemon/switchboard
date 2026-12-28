// Small parts of the shop: pictures that are painted when they come into view, and rows to choose from.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Item } from '../../../shared/office'
import { Limited } from '../office/limited'
import { amountText } from '../room/safe'
import { Btn, paintItem, Pic } from './OfficeUi'

/** 24k, not 24.0k: prices in the shop are round. */
export const short = (n: number): string => amountText(n).replace(/\.?0+(?=[kMB])/, '')

/* ---------- Pictures ---------- */

const pictures = new Limited<HTMLCanvasElement>(300)
const wanted = new Map<string, { make: () => HTMLCanvasElement; tell: Set<() => void> }>()
let frame = 0
/** A few in each frame, so that scrolling stays smooth. */
function paintSome(): void {
  frame = 0
  const end = performance.now() + 6
  let n = 0
  for (const [key, { make, tell }] of wanted) {
    wanted.delete(key)
    pictures.set(key, make())
    for (const f of tell) f()
    if (++n === 8 || performance.now() > end) break
  }
  if (wanted.size) frame = requestAnimationFrame(paintSome)
}

/** A picture that's painted when its turn comes, as long as it's still on show by then. */
export function LatePic({ id, make, box }: { id: string; make: () => HTMLCanvasElement; box: [number, number] }) {
  const [, again] = useState(0)
  const img = pictures.get(id)
  useEffect(() => {
    if (img) return
    const tell = () => again((n) => n + 1)
    let w = wanted.get(id)
    if (!w) wanted.set(id, (w = { make, tell: new Set() }))
    w.tell.add(tell)
    frame ||= requestAnimationFrame(paintSome)
    return () => { w.tell.delete(tell); if (!w.tell.size && wanted.get(id) === w) wanted.delete(id) }
  }, [id, !img])
  return <span className="c-pic" style={{ width: box[0], height: box[1] }}>{img && <Pic img={img} box={box} className={img.width > box[0] || img.height > box[1] ? 'large' : ''} />}</span>
}
export const Thing = ({ item, tint = 0, turn = 0, box }: { item: Item; tint?: number; turn?: number; box: [number, number] }) =>
  <LatePic id={`${item.id} ${tint} ${turn}`} make={() => paintItem(item, tint, turn)} box={box} />

/** Arrow keys go through the buttons, and only one of them is a stop for Tab. */
export function arrows(e: KeyboardEvent<HTMLElement>): void {
  const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
  if (!by || e.ctrlKey || e.altKey || e.metaKey) return
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('button')]
  const i = all.indexOf(e.target as HTMLElement)
  if (i < 0) return
  e.preventDefault()
  const next = all[(i + by + all.length) % all.length]
  next.focus()
  next.click()
}

/** One row to choose from, with the chosen one in the middle and buttons to the next. */
export function Strip({ label, all, value, onPick }: { label: string; all: { id: string; name: string; pic: ReactNode }[]; value: string; onPick: (id: string) => void }) {
  const row = useRef<HTMLDivElement>(null)
  const at = all.findIndex((x) => x.id === value)
  useLayoutEffect(() => {
    const r = row.current!
    const b = r.children[at] as HTMLElement | undefined
    if (b) r.scrollLeft = b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2
  }, [at, all.length])
  const to = (i: number) => onPick(all[(i + all.length) % all.length].id)
  return (
    <div className="c-styles">
      <Btn icon="left" aria-label={`${label}: previous`} title="Previous" onClick={() => to(at < 0 ? 0 : at - 1)} />
      <div className="c-strip" ref={row} role="radiogroup" aria-label={label} onKeyDown={arrows}>
        {all.map((x, n) => <button key={x.id} role="radio" aria-checked={n === at} tabIndex={n === Math.max(0, at) ? 0 : -1} aria-label={x.name} title={x.name} onClick={() => onPick(x.id)}>{x.pic}</button>)}
      </div>
      <Btn icon="right" aria-label={`${label}: next`} title="Next" onClick={() => to(at + 1)} />
    </div>
  )
}
