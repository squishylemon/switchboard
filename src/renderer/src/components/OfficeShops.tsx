// The shops for the player's own things: a desk, piece by piece, and a car with extras.
// Whatever is picked shows on the real desk or car first; money only moves with the button below.
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import {
  CAR, CAR_MODS, CARS, choiceOf, ELECTRIC_PRICE, freeFunds, GEAR, modCost, modelOf, modFits, modPrice, NO_MODS, NOBODY, PLAIN, PLATE_PRICE, PLATE_TEXT, plateText, pieceCost, PIECES, TOYS, UNDERGLOW_PRICE, workspaceOf,
  type CarMod, type CarModel, type CarMods, type CarSpec, type OfficeState, type Own, type Piece, type Toy, type Workspace
} from '../../../shared/office'
import { isElectric } from '../../../shared/plot'
import { api } from '../api'
import { CAR_COLORS, doorName, drawCar, drawCarLights, drawUnderglow } from '../office/cars'
import { CAM_H, CAM_W, drawCam, drawChair, drawDesk, drawPiece } from '../office/desk'
import { Desktop } from '../office/desktop'
import { FLOOR_ART } from '../office/furniture'
import { outline, paint } from '../room/art'
import { drawText, fontText, textWidth } from '../room/font'
import { amountText } from '../room/safe'
import { useApp } from '../state'
import { Btn, Ico, lookOf, Pic, Sure, tooDear, wallOf } from './OfficeUi'

const oops = (e: unknown): void => useApp.getState().showToast((e as Error).message)
const done = (text: string): void => useApp.getState().showToast(text, 'info')

/** 300k, not 300.0k: prices are round. As `short` in catalogUi. */
const round = (n: number): string => amountText(n, true)
export const Price = ({ n, funds }: { n: number; funds: number }) => (
  <span className={`o-price ${n > funds ? 'o-bad' : ''}`}>{n ? <><Ico name="coin" scale={0.75} /> {round(n)}</> : 'Free'}</span>
)

let cup: HTMLCanvasElement | null = null
/** The award. */
export function Cup({ scale = 1 }: { scale?: number }) {
  cup ??= outline(paint(11, 12, (px) => { px(2, 0, 7, 6, '#f6c945'); px(2, 0, 7, 1, '#fff0a8'); px(2, 1, 2, 4, '#ffe07a'); px(8, 1, 1, 5, '#dd9f2c'); px(0, 1, 2, 1, '#f6c945'); px(0, 2, 1, 2, '#f6c945'); px(1, 4, 1, 1, '#dd9f2c'); px(9, 1, 2, 1, '#f6c945'); px(10, 2, 1, 2, '#dd9f2c'); px(9, 4, 1, 1, '#dd9f2c'); px(3, 6, 5, 1, '#dd9f2c'); px(5, 7, 1, 2, '#f6c945'); px(3, 9, 5, 1, '#f6c945'); px(2, 10, 7, 2, '#8f5330'); px(2, 10, 7, 1, '#cf8f54') }))
  return <Pic img={cup} scale={scale} className="o-ico" />
}

/** Tabs that the arrow keys go through. */
export function Tabs<T extends string>({ label, value, all, onPick }: { label: string; value: T; all: [T, ReactNode][]; onPick: (t: T) => void }) {
  return (
    <div
      className="o-tabs" role="tablist" aria-label={label}
      onKeyDown={(e) => {
        const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (!by) return
        e.preventDefault()
        const i = (all.findIndex(([t]) => t === value) + by + all.length) % all.length
        onPick(all[i][0])
        ;(e.currentTarget.children[i] as HTMLElement).focus()
      }}
    >
      {all.map(([t, text]) => <button key={t} role="tab" aria-selected={t === value} tabIndex={t === value ? 0 : -1} onClick={() => onPick(t)}>{text}</button>)}
    </div>
  )
}

/* ---------- Colours ---------- */

type Named = [value: string, name: string]
const PAINTS: Named[] = [['#f7f3ea', 'White'], ['#9aa3ad', 'Grey'], ['#30333f', 'Black'], ['#8f5330', 'Brown'], ['#c49a62', 'Sand'], ['#c0453c', 'Red'], ['#e58a3c', 'Orange'], ['#f0c04a', 'Yellow'], ['#5fa04e', 'Green'], ['#3f8f8a', 'Teal'], ['#3f7fc4', 'Blue'], ['#5b4fb0', 'Violet'], ['#a04fa0', 'Purple'], ['#e58ab0', 'Pink']]
const LIGHTS: Named[] = [['#5be0ff', 'Ice blue'], ['#4a7dff', 'Blue'], ['#a86bff', 'Violet'], ['#ff5bd0', 'Pink'], ['#ff4a4a', 'Red'], ['#ff9a3c', 'Orange'], ['#ffe05b', 'Yellow'], ['#5bff8f', 'Green']]
const CAR_PAINTS: Named[] = CAR_COLORS.map((c, i) => [c.split(' ')[0], ['Red', 'Blue', 'Yellow', 'Green', 'White', 'Black', 'Pink', 'Teal', 'Orange'][i] ?? `Colour ${i + 1}`])

/** Swatches to choose one of, with the arrow keys as well. */
function Colours({ label, value, all, onPick, none }: { label: string; value: string | null; all: Named[]; onPick: (v: string | null) => void; none?: string }) {
  const name = useId()
  const list: [string | null, string][] = [...(none ? [[null, none] as [null, string]] : []), ...(value && !all.some(([v]) => v === value) ? [[value, 'The one it has'] as Named] : []), ...all]
  return (
    <fieldset className="o-colours">
      <legend>{label}</legend>
      <div>
        {list.map(([v, text]) => (
          <label key={text} title={text} className={v ? '' : 'none'} style={v ? { background: v } : undefined}>
            <input type="radio" name={name} checked={v === value} aria-label={text} onChange={() => onPick(v)} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Something to choose, with its picture and price. */
export function Ware({ on, img, box = [92, 56], name, note, title, onPick, badge }: { on: boolean; img: HTMLCanvasElement | null; box?: [number, number]; name: string; note: ReactNode; title?: string; onPick: () => void; badge?: string }) {
  return (
    <div className={`o-ware ${on ? 'on' : ''}`}>
      <button aria-pressed={on} title={title} onClick={onPick}>
        {img ? <Pic img={img} box={box} /> : <span className="o-nothing" aria-hidden />}
        <b>{name}</b>
        {note}
      </button>
      {badge && <span className="o-badge">{badge}</span>}
    </div>
  )
}
const Mine = ({ children }: { children: ReactNode }) => <span className="o-price o-dim">{children}</span>

/** What the button does, and why it can't. */
export function Till({ children, cost, state, note }: { children: ReactNode; cost: number; state: Pick<OfficeState, 'funds' | 'loan'>; note?: ReactNode }) {
  return (
    <div className="o-foot o-till" role="status">
      {children}
      {tooDear(state, cost) ? <span className="o-bad">{tooDear(state, cost)}</span> : note && <span className="o-dim">{note}</span>}
    </div>
  )
}

/* ---------- A desk of one's own ---------- */

const PIECE: Record<Piece, string> = { desk: 'Desk', chair: 'Chair', monitors: 'Monitor', keyboard: 'Keyboard', mouse: 'Mouse', pad: 'Mousepad', lamp: 'Lamp', plant: 'Plant', mug: 'Mug', toys: 'Toys', headset: 'Headset', controller: 'Controller', strip: 'Light strip' }
const ORDER: Piece[] = ['desk', 'chair', 'monitors', 'keyboard', 'mouse', 'pad', 'lamp', 'plant', 'mug', 'toys', 'headset', 'controller', 'strip']
const TOY_NAME: Record<Toy, string> = { duck: 'Rubber duck', robot: 'Robot', dino: 'Dinosaur', cube: 'Cube', plush: 'Teddy', photo: 'Photo', headphones: 'Headphones', globe: 'Globe', rocket: 'Rocket', camera: 'Camera', figure: 'Hero', speaker: 'Speaker' }
const MAX_TOYS = 4
/** For a mousepad with a drawing, when there's none yet. */
const HEART = ['0000000000000000', '0001110011100000', '0011211111110000', '0011111111110000', '0001111111100000', '0000111111000000', '0000011110000000', '0000001100000000']

/** The part of a piece that costs money. Its colours are free. */
function madeAs(p: Piece, w: Workspace): string {
  if (p === 'toys') return [...w.toys].sort().join()
  if (p === 'mug' || p === 'strip') return String(!!w[p])
  if (p === 'keyboard') return `${w.keyboard.size} ${!!w.keyboard.glow}`
  if (p === 'pad') return `${w.pad.pattern} ${w.pad.wide}`
  return choiceOf(p, w)
}
/** The same desk with another choice for one piece. */
function choose(p: keyof typeof GEAR, id: string, w: Workspace): Workspace {
  switch (p) {
    case 'desk': return { ...w, desk: { ...w.desk, style: id as Workspace['desk']['style'] } }
    case 'chair': return { ...w, chair: { ...w.chair, style: id as Workspace['chair']['style'] } }
    case 'controller': return { ...w, controller: id === 'none' ? null : { style: id as 'pad', color: w.controller?.color ?? '#5b4fb0' } }
    case 'headset': return { ...w, headset: id === 'none' ? null : { style: id as 'buds', color: w.headset?.color ?? '#e58a3c' } }
    case 'monitors': return { ...w, monitors: id as Workspace['monitors'] }
    case 'keyboard': return { ...w, keyboard: { ...w.keyboard, size: id as 'full' } }
    case 'mouse': return { ...w, mouse: { ...w.mouse, shape: id as 'classic' } }
    case 'pad': return { ...w, pad: { ...w.pad, pattern: id as 'plain', art: id === 'art' ? w.pad.art ?? HEART : null } }
    case 'lamp': return { ...w, lamp: id as 'none' }
    case 'plant': return { ...w, plant: id as 'none' }
  }
}
const nameOf = (p: Piece, w: Workspace): string =>
  p === 'pad' && w.pad.pattern === 'art' ? 'Mousepad with a drawing' : p in GEAR ? GEAR[p as keyof typeof GEAR].find((g) => g.id === choiceOf(p as keyof typeof GEAR, w))?.name ?? PIECE[p] : p === 'toys' ? w.toys.map((t) => TOY_NAME[t]).join(', ') || 'No toys' : p === 'strip' && !w.strip ? 'No light strip' : PIECE[p]

/** The desk as it would look, in the office or up close. */
function DeskPreview({ state, ws, close }: { state: OfficeState; ws: Workspace; close: boolean }) {
  const [desktop] = useState(() => new Desktop('you', ['coffee', 'books']))
  const img = useMemo(() => {
    if (close) {
      return paint(CAM_W, CAM_H, (_, g) => {
        // A few steps, so that the picture has settled
        for (let i = 0; i < 2; i++) drawCam(g, { ws, look: lookOf('you', state), tint: 0, papers: 0, live: NOBODY, seated: false, playing: false, state: 'on', wall: wallOf(state.wall), desktop, still: true }, 0, 1e6 + i * 50)
      })
    }
    return paint(100, 62, (px, g) => {
      const [a, b] = wallOf(state.wall)
      px(0, 0, 100, 24, a)
      for (let x = 0; x < 100; x += 12) px(x, 0, 6, 24, b)
      let s = 7
      if (FLOOR_ART[state.floor]) FLOOR_ART[state.floor](px, 0, 24, 100, 38, () => (s = (s * 16807) % 2147483647) / 2147483647)
      else px(0, 24, 100, 38, '#b98a5a')
      px(0, 23, 100, 2, 'rgba(40,20,10,0.35)')
      const wide = 48
      const x = 50 - wide / 2
      g.fillStyle = 'rgba(30,15,10,0.22)'
      g.fillRect(x + 1, 48, wide - 2, 4)
      drawDesk(g, x, 28, { ws, tint: 0, turn: 0, papers: 0, state: 'rest', screens: [], writing: false }, 0, 1e6, wide)
      drawChair(g, 50, 59, ws.chair, true)
    })
  }, [JSON.stringify(ws), close, state.wall, state.floor])
  return <Pic img={img} box={[300, 186]} />
}

export function GearShop({ state }: { state: OfficeState }) {
  const own = state.mine
  const [piece, setPiece] = useState<Piece>('desk')
  const [draft, setDraft] = useState(own.wish)
  const [near, setNear] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  // Only one piece at a time is tried on; the others stay as they are.
  useEffect(() => setDraft(own.wish), [piece, JSON.stringify(own.wish)])
  const has = own.bought.includes(piece)
  const preview = workspaceOf({ wish: draft, bought: has ? own.bought : [...own.bought, piece] })
  // Until something is bought, the plain one is theirs already.
  const base = has ? own.wish : PLAIN
  const have = (w: Workspace) => (has || !pieceCost(piece, w)) && madeAs(piece, w) === madeAs(piece, base)
  const mine = have(draft)
  const cost = mine ? 0 : pieceCost(piece, draft)
  const same = mine && JSON.stringify([draft[piece], draft.bezel]) === JSON.stringify([base[piece], piece === 'monitors' ? base.bezel : draft.bezel])
  const without = !draft[piece] || draft[piece] === 'none' || (piece === 'toys' && !draft.toys.length)
  const small = piece === 'desk' || piece === 'chair'
  const close = near ?? !small
  const buy = async () => {
    setBusy(true)
    try {
      await api.office.gear(state.id, 'you', piece, draft)
      done(cost ? `${nameOf(piece, draft)}: bought for ${amountText(cost)}` : 'Done, and it cost nothing')
    } catch (e) { oops(e) } finally { setBusy(false) }
  }
  const colour = (label: string, value: string, set: (v: string) => Workspace, all = PAINTS) => <Colours key={label} label={label} value={value} all={all} onPick={(v) => v && setDraft(set(v))} />
  const d = draft
  const colours: ReactNode[] =
    piece === 'desk' ? (d.desk.style === 'plain' ? [] : [colour('Colour', d.desk.color, (v) => ({ ...d, desk: { ...d.desk, color: v } }))])
    : piece === 'chair' ? [colour('Colour', d.chair.color, (v) => ({ ...d, chair: { ...d.chair, color: v } }))]
    : piece === 'monitors' ? [colour('Frame', d.bezel, (v) => ({ ...d, bezel: v }))]
    : piece === 'keyboard' ? [
        colour('Case', d.keyboard.case, (v) => ({ ...d, keyboard: { ...d.keyboard, case: v } })), colour('Keys', d.keyboard.keys, (v) => ({ ...d, keyboard: { ...d.keyboard, keys: v } })), colour('Special keys', d.keyboard.accent, (v) => ({ ...d, keyboard: { ...d.keyboard, accent: v } })),
        <Colours key="glow" label={`Light under the keys (+${amountText(15_000)})`} value={d.keyboard.glow} all={LIGHTS} none="No light" onPick={(v) => setDraft({ ...d, keyboard: { ...d.keyboard, glow: v } })} />
      ]
    : piece === 'mouse' ? [colour('Colour', d.mouse.color, (v) => ({ ...d, mouse: { ...d.mouse, color: v } })), colour('Wheel and buttons', d.mouse.accent, (v) => ({ ...d, mouse: { ...d.mouse, accent: v } }))]
    : piece === 'pad' ? d.pad.colors.slice(0, d.pad.pattern === 'plain' ? 1 : 3).map((c, i) => colour(['Background', 'Pattern', 'Second colour'][i], c, (v) => ({ ...d, pad: { ...d.pad, colors: d.pad.colors.map((x, k) => (k === i ? v : x)) as Workspace['pad']['colors'] } })))
    : piece === 'mug' ? [colour('Colour', d.mug, (v) => ({ ...d, mug: v }))]
    : piece === 'headset' && d.headset ? [colour('Colour', d.headset.color, (v) => ({ ...d, headset: { ...d.headset!, color: v } }))]
    : piece === 'controller' && d.controller ? [colour('Colour', d.controller.color, (v) => ({ ...d, controller: { ...d.controller!, color: v } }))]
    : piece === 'strip' ? [<Colours key="strip" label="Light" value={d.strip} all={LIGHTS} none="No light strip" onPick={(v) => setDraft({ ...d, strip: v })} />]
    : []
  return (
    <>
      <div className="o-stage">
        <DeskPreview state={state} ws={preview} close={close} />
        <span className="o-switch" role="group" aria-label="How to look at it">
          <button aria-pressed={!close} onClick={() => setNear(false)}>In the office</button>
          <button aria-pressed={close} onClick={() => setNear(true)}>Up close</button>
        </span>
      </div>
      <section>
        <h3 className="o-text">What for your desk?</h3>
        <div className="o-roles pieces">
          {ORDER.map((p) => <button key={p} aria-pressed={p === piece} onClick={() => { setPiece(p); setNear(null) }}>{PIECE[p]}{own.bought.includes(p) && !!own.wish[p] && own.wish[p] !== 'none' && <Ico name="check" scale={0.75} />}</button>)}
        </div>
      </section>
      <section>
        <h3 className="o-text">{PIECE[piece]}</h3>
        {piece === 'toys' ? (
          <>
            <p className="o-dim">Up to {MAX_TOYS}. {amountText(6000)} for each, and changing them means buying the new set.</p>
            <div className="o-shop">
              {TOYS.map((t) => {
                const on = d.toys.includes(t)
                return <Ware key={t} on={on} name={TOY_NAME[t]} img={drawPiece('toys', { ...d, toys: [t] })} box={[60, 34]} note={null} onPick={() => (on || d.toys.length < MAX_TOYS ? setDraft({ ...d, toys: on ? d.toys.filter((x) => x !== t) : [...d.toys, t] }) : done(`There’s room for ${MAX_TOYS}. Take one away first`))} />
              })}
            </div>
          </>
        ) : piece in GEAR ? (
          <div className="o-shop">
            {GEAR[piece as keyof typeof GEAR].map((g) => {
              const w = choose(piece as keyof typeof GEAR, g.id, d)
              return <Ware key={g.id} on={choiceOf(piece as keyof typeof GEAR, d) === g.id} name={nameOf(piece, w)} img={g.id === 'none' ? null : drawPiece(piece, w)} note={have(w) ? <Mine>Yours</Mine> : <Price n={pieceCost(piece, w)} funds={freeFunds(state)} />} onPick={() => setDraft(w)} />
            })}
          </div>
        ) : null}
        {piece === 'pad' && <label className="o-check"><input type="checkbox" checked={d.pad.wide} onChange={(e) => setDraft({ ...d, pad: { ...d.pad, wide: e.target.checked } })} /> Wide enough for the keyboard, too (+{amountText(5000)})</label>}
        {colours}
      </section>
      <Till cost={cost} state={state} note={same ? undefined : cost ? 'From the studio’s safe. It replaces what’s there now.' : without && has ? 'Getting one again costs the full price.' : 'Colours are free.'}>
        <Btn look="go" icon={cost ? 'coin' : undefined} disabled={busy || same || !!tooDear(state, cost) || (without && !has)} onClick={buy}>
          {without ? (same || !has ? 'Pick one above' : 'Put it away') : same ? 'This is how it is' : mine ? 'Change the colour' : !cost ? 'Swap it for free' : `Buy for ${amountText(cost)}`}
        </Btn>
      </Till>
    </>
  )
}

/** Everything somebody has bought for their desk so far. */
export function PieceGallery({ own }: { own: Pick<Own, 'wish' | 'bought'> }) {
  const ws = workspaceOf(own)
  const have = PIECES.filter((p) => own.bought.includes(p) && ws[p] && ws[p] !== 'none' && (p !== 'toys' || ws.toys.length))
  if (!have.length) return <p className="o-dim">Nothing yet.</p>
  return (
    <ul className="o-pieces">
      {have.map((p) => <li key={p}><Pic img={drawPiece(p, ws)} box={[92, 56]} /><span>{nameOf(p, ws)}</span></li>)}
    </ul>
  )
}

/* ---------- Cars ---------- */

/** A number plate one can read. */
function drawPlate(g: CanvasRenderingContext2D, mid: number, y: number, text: string): void {
  const says = fontText(text) || '?'
  const w = textWidth(says) + 9
  const x = Math.round(mid - w / 2)
  for (const [dx, dy, dw, dh, c] of [[0, 0, w, 13, '#2a1a1a'], [1, 1, w - 2, 11, '#fdfbf2'], [1, 1, 3, 11, '#3f6ea8']] as const) { g.fillStyle = c; g.fillRect(x + dx, y + dy, dw, dh) }
  drawText(g, says, x + 6, y + 3, '#2a2c38')
}

/** A car from three sides, by day or at night with its lights on. */
export function CarStage({ car, night }: { car: CarSpec; night: boolean }) {
  const img = useMemo(() => paint(110, 62, (px, g) => {
    px(0, 0, 110, 62, night ? '#232640' : '#7d808c')
    for (let i = 0; i < 90; i++) px((i * 37) % 110, (i * 23) % 62, 2, 1, night ? '#2b2f4c' : i % 2 ? '#868995' : '#757884')
    for (const x of [54, 82]) px(x, 6, 1, 52, night ? '#4a4f70' : '#a9acb6')
    const places = [[27, 52, 'right'], [68, 58, 'down'], [96, 58, 'up']] as const
    if (night) for (const [x, y, dir] of places) drawUnderglow(g, x, y, dir, car, 1)
    if (car.mods?.plate) drawPlate(g, 27, 1, car.mods.plate)
    const cars = paint(110, 62, (_, q) => {
      for (const [x, y, dir] of places) drawCar(q, x, y, dir, night ? { ...car, mods: { ...(car.mods ?? NO_MODS), underglow: null } } : car)
      if (night) { q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(16,18,52,0.5)'; q.fillRect(0, 0, 110, 62) }
    })
    g.drawImage(cars, 0, 0)
    if (!night) return
    for (const [x, y, dir] of places) drawCarLights(g, x, y, dir, car)
    const [lamp, beam] = { warm: ['#fff2a8', 'rgba(255,242,168,0.35)'], lashes: ['#fff2a8', 'rgba(255,242,168,0.35)'], white: ['#e4f2ff', 'rgba(196,226,255,0.4)'], yellow: ['#ffc62e', 'rgba(255,198,46,0.4)'] }[car.mods?.lights ?? 'warm']
    for (const x of [60, 76]) { px(x - 2, 50, 4, 3, lamp); px(x - 4, 54, 8, 3, beam) }
  }), [JSON.stringify(car), night, doorName(car)])
  return <Pic img={img} box={[334, 190]} />
}

type Part = Exclude<CarMod, 'underglow'>
const EXTRAS: [Part, string][] = [['finish', 'Finish'], ['livery', 'Paintwork'], ['wheels', 'Wheels'], ['spoiler', 'Spoiler'], ['roof', 'On the roof'], ['tint', 'Windows'], ['mirror', 'Hanging from the mirror'], ['lights', 'Front lights']]
/** The workshop's counters, so that nobody has to pass everything to get to the lamps. */
type Bay = 'paint' | 'body' | 'light' | 'more'
const BAYS: [Bay, string][] = [['paint', 'Paint'], ['body', 'Body'], ['light', 'Lights'], ['more', 'More']]
const BAY: Record<Bay, Part[]> = { paint: ['finish', 'livery'], body: ['wheels', 'spoiler', 'roof', 'tint'], light: ['lights'], more: ['mirror'] }
/** What can be had for a car, cheapest first, and what it has already. */
const choices = (m: CarModel, k: Part, now: CarMods) => CAR_MODS[k].filter((x) => now[k] === x.id || modFits(m, k, x.id as never)).sort((a, b) => a.price - b.price)
const BY_PRICE = [...CARS].sort((a, b) => a.price - b.price)
/** A small picture of a car, with room for a wing. */
const carPic = (car: CarSpec): HTMLCanvasElement => paint(60, 40, (_, g) => drawCar(g, 30, 37, 'left', car))
/** The extras somebody's car has, in words. */
export function extrasOf(car: CarSpec): string[] {
  const m = { ...NO_MODS, ...car.mods }
  return [...EXTRAS.filter(([k]) => modPrice(k, m[k]) > 0).map(([k]) => CAR_MODS[k].find((x) => x.id === m[k])!.name.toLowerCase()), ...(m.electric ? ['electric motor'] : []), ...(m.plate ? ['number plate'] : []), ...(m.underglow ? ['neon underglow'] : [])]
}
const named = (list: string[]): string => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] ?? '')

export function CarShop({ state }: { state: OfficeState }) {
  const { car } = state.mine
  const model = modelOf(car)
  const now: CarMods = { ...NO_MODS, ...car.mods }
  const [bay, setBay] = useState<Bay>('paint')
  const [mode, setMode] = useState<'shop' | 'workshop'>('workshop')
  const [night, setNight] = useState(false)
  const [pick, setPick] = useState(model.id)
  const [color, setColor] = useState(car.color % CAR_COLORS.length)
  const [mods, setMods] = useState<CarMods>(now)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setPick(model.id); setColor(car.color % CAR_COLORS.length); setMods(now) }, [JSON.stringify(car), mode])
  const other = mode === 'shop' && pick !== model.id
  const shown: CarSpec = other ? { kind: CAR[pick].kind, model: pick, color, extra: 'none', mods: NO_MODS } : { ...car, model: model.id, color, mods: mode === 'shop' ? now : mods }
  const changed = (Object.keys(mods) as (keyof CarMods)[]).filter((k) => mods[k] !== now[k])
  const cost = other ? CAR[pick].price : mode === 'workshop' ? changed.reduce((n, k) => n + modCost(now, k, mods[k] as never), 0) : 0
  const painted = color !== car.color % CAR_COLORS.length
  const go = async () => {
    setBusy(true)
    try {
      if (other) await api.office.car(state.id, 'you', { model: pick, color })
      else {
        if (changed.length) await api.office.tune(state.id, 'you', Object.fromEntries(changed.map((k) => [k, mods[k]])))
        if (painted) await api.office.car(state.id, 'you', { ...car, model: model.id, color })
      }
      done(other ? `The ${CAR[pick].name} is yours` : 'The workshop is done')
    } catch (e) { oops(e) } finally { setBusy(false) }
  }
  const lost = extrasOf(car)
  return (
    <>
      <div className="o-stage">
        <CarStage car={shown} night={night} />
        <span className="o-switch" role="group" aria-label="Time of day">
          <button aria-pressed={!night} onClick={() => setNight(false)}>By day</button>
          <button aria-pressed={night} onClick={() => setNight(true)}>At night</button>
        </span>
      </div>
      <section>
        <h3 className="o-text">{modelOf(shown).name}</h3>
        <p className="o-dim">{modelOf(shown).note ?? (other ? 'A new one, straight from the dealer.' : 'This is your car.')}</p>
        <div className="o-choice" role="group" aria-label="What to do">
          <button aria-pressed={mode === 'workshop'} onClick={() => setMode('workshop')}>Change this car</button>
          <button aria-pressed={mode === 'shop'} onClick={() => setMode('shop')}>Buy another car</button>
        </div>
      </section>
      <Colours label="Colour (free)" value={CAR_PAINTS[color][0]} all={CAR_PAINTS} onPick={(v) => setColor(CAR_PAINTS.findIndex(([c]) => c === v))} />
      {mode === 'shop' ? (
        <section>
          <h3 className="o-text">Cars</h3>
          <div className="o-shop cars">
            {BY_PRICE.map((m) => (
              <Ware key={m.id} on={pick === m.id} name={m.name} title={m.note} badge={m.super && 'Super car'} box={[124, 80]} img={carPic({ kind: m.kind, model: m.id, color, extra: 'none', mods: NO_MODS })} note={m.id === model.id ? <Mine>Yours</Mine> : <Price n={m.price} funds={freeFunds(state)} />} onPick={() => setPick(m.id)} />
            ))}
          </div>
        </section>
      ) : (
        <>
          <Tabs label="Workshop" value={bay} all={BAYS} onPick={setBay} />
          {EXTRAS.filter(([k]) => BAY[bay].includes(k) && choices(model, k, now).length > 1).map(([k, label]) => (
            <section key={k}>
              <h3 className="o-text">{label}</h3>
              <div className="o-shop">
                {choices(model, k, now).map((m) => (
                  <Ware key={m.id} on={mods[k] === m.id} name={m.name} img={carPic({ ...shown, mods: { ...mods, underglow: null, [k]: m.id, ...(m.id === 'twotone' && mods.second === color ? { second: (color + 1) % CAR_PAINTS.length } : {}) } })} note={now[k] === m.id ? <Mine>Now</Mine> : <Price n={m.price} funds={freeFunds(state)} />} onPick={() => setMods({ ...mods, [k]: m.id, ...(m.id === 'twotone' && mods.second === color ? { second: (color + 1) % CAR_PAINTS.length } : {}) })} />
                ))}
              </div>
              {k === 'finish' && mods.finish === 'twotone' && <Colours label="Second colour (free)" value={CAR_PAINTS[mods.second % CAR_PAINTS.length][0]} all={CAR_PAINTS} onPick={(v) => setMods({ ...mods, second: CAR_PAINTS.findIndex(([c]) => c === v) })} />}
            </section>
          ))}
          {bay === 'more' && (
            <section>
              <h3 className="o-text">Number plate</h3>
              <label className="o-label">
                Up to {PLATE_TEXT} letters and digits{now.plate ? ' (another text is free)' : ` (${round(PLATE_PRICE)})`}
                <input className="o-field" value={mods.plate} spellCheck={false} autoComplete="off" placeholder="Plain" onChange={(e) => setMods({ ...mods, plate: e.target.value.endsWith(' ') && plateText(e.target.value).length < PLATE_TEXT && plateText(e.target.value) ? `${plateText(e.target.value)} ` : plateText(e.target.value) })} onBlur={() => setMods({ ...mods, plate: plateText(mods.plate) })} />
              </label>
              <p className="o-dim">It’s on the front and the back. On the road it’s too small to read, up there you see it close up.</p>
            </section>
          )}
          {bay === 'more' && !(now.electric || !isElectric(car)) && <section><h3 className="o-text">Motor</h3><p className="o-row"><Ico name="check" /> Electric from the start. It plugs in at a charging point.</p></section>}
          {bay === 'more' && (now.electric || !isElectric(car)) && (
            <section>
              <h3 className="o-text">Motor</h3>
              {now.electric ? <p className="o-row"><Ico name="check" /> Electric. It plugs in at a charging point.</p> : (
                <div className="o-row">
                  <Btn aria-pressed={!!mods.electric} onClick={() => setMods({ ...mods, electric: mods.electric ? now.electric : true })}>Make it electric</Btn>
                  <Price n={ELECTRIC_PRICE} funds={freeFunds(state)} />
                  <span className="o-dim">No petrol: it plugs in at a charging point.</span>
                </div>
              )}
            </section>
          )}
          {bay === 'light' && <Colours label={`Neon underglow${now.underglow ? ' (another colour is free)' : ` (${round(UNDERGLOW_PRICE)})`}`} value={mods.underglow} all={LIGHTS} none="No underglow" onPick={(v) => { setMods({ ...mods, underglow: v }); if (v) setNight(true) }} />}
        </>
      )}
      <Till cost={cost} state={state} note={other ? (lost.length ? `The ${model.name} goes, and so do its ${named(lost)}.` : `The ${model.name} goes.`) : cost ? 'From the studio’s safe.' : changed.length ? 'Taking something off is free. Putting it back costs again.' : undefined}>
        {other ? (
          <Sure ask={`Swap the ${model.name} for a ${CAR[pick].name}? That’s ${round(cost)}${lost.length ? `, and the ${named(lost)} can’t be moved over` : ''}.`} yes={`Buy the ${CAR[pick].name}`} onYes={go} disabled={busy || !!tooDear(state, cost)}>
            {(ask) => <Btn look="go" icon="coin" disabled={busy || !!tooDear(state, cost)} onClick={ask}>Buy for {round(cost)}…</Btn>}
          </Sure>
        ) : (
          <Btn look="go" icon={cost ? 'coin' : undefined} disabled={busy || !!tooDear(state, cost) || !(painted || (mode === 'workshop' && changed.length))} onClick={go}>
            {cost ? `Fit it for ${round(cost)}` : mode === 'workshop' && changed.length ? 'Change it for free' : painted ? 'Paint it for free' : mode === 'shop' ? 'Pick a car above' : 'Pick something above'}
          </Btn>
        )}
      </Till>
    </>
  )
}
