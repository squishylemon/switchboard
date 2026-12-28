// The shop's pages about the place itself: the building with its wallpaper and floor, the house from outside, the sign, the car park and a photo.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { STYLE, STYLES } from '../../../shared/catalog/styles'
import { BUILDINGS, CAR, CARS, FLOORS, ITEM, MANAGER, WALLS, YOU, type OfficeState } from '../../../shared/office'
import {
  FREE_SIGN, FRONT_PRICES, isBaySign, LOT_LEVELS, LOT_PAINTS, MARKINGS, NO_LOT, roomOutside, SHOWROOM, SIGN_LETTERINGS, SIGN_LIGHTS, SIGN_PLACES, SIGN_SHAPES, SIGN_TEXT, signPrice, SPACES, SURFACES, swapCost, VISITORS,
  type HouseFront, type Lot, type Sign, type SignLettering, type SignLight, type SignPlace, type SignShape
} from '../../../shared/plot'
import { api } from '../api'
import { CAR_COLORS, drawCar } from '../office/cars'
import { drawHouseEdge, HOUSE_FRONTS, makeHouseFront } from '../office/frontArt'
import { paintLot } from '../office/lotArt'
import { drawOutdoorSign, drawSignGlow, SIGN_GLOWS, signLamps, signSize, signText, type SignSpec } from '../office/signArt'
import { DOOR, drawDoor, floorOfTier, OUT, T, WALL_H } from '../office/world'
import { paint } from '../room/art'
import { useApp } from '../state'
import { arrows, LatePic, short, Strip } from './catalogUi'
import { eachText, oops } from './OfficePeople'
import { Price, Tabs } from './OfficeShops'
import { useOffice } from './officePanels'
import { Btn, Ico, Pick, Stepper, Sure, Swatch } from './OfficeUi'

/** One of the shop's pages behind a button, with the way back. */
export function Sub({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className="o-scroll c-sub">
      <header className="o-row"><Btn icon="left" autoFocus aria-label="Back to the shop" title="Back" onClick={onBack} /><h3 className="o-text">{title}</h3></header>
      {children}
    </div>
  )
}

/** What it costs, or what comes back: for a button. */
const doFor = (what: string, n: number): string => (n > 0 ? `${what} for ${short(n)}` : n < 0 ? `${what}, get ${short(-n)} back` : what)

/* ---------- The sign ---------- */

const PLACE: [SignPlace, string][] = [['path', 'By the path'], ['roof', 'On the roof'], ['road', 'By the road']]
const SHAPE: Record<SignShape, string> = { board: 'Board on posts', hanging: 'Hanging sign', letters: 'Loose letters', slab: 'Stone slab', arch: 'Arch over the path', marquee: 'Marquee', pylon: 'Tall pylon', display: 'Pixel display' }
const LETTERING: Record<SignLettering, string> = { pixel: 'Pixel', bold: 'Bold', outlined: 'Outlined', stencil: 'Stencil', script: 'Script' }
const LIGHT: Record<SignLight, string> = { none: 'None', spots: 'Spots', glow: 'Glowing', bulbs: 'Bulbs', neon: 'Neon' }

/** The sign as it will stand there, by day or by night. */
function SignView({ spec, night }: { spec: SignSpec; night: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const still = useOffice().sim?.still ?? false
  const [width, setWidth] = useState(330)
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)))
    o.observe(box.current!)
    return () => o.disconnect()
  }, [])
  const dpr = window.devicePixelRatio || 1
  /** With a low window, more room for what can be chosen. */
  const most = window.innerHeight < 760 ? 130 : 190
  const size = signSize(spec)
  const roof = spec.place === 'roof'
  const k = Math.max(1, Math.min(3, Math.floor((width * dpr) / (size.w + 24)), Math.floor((most * dpr) / (size.h + 34))))
  const w = Math.floor((width * dpr) / k)
  const h = Math.max(size.h + 34, Math.floor(((most - 30) * dpr) / k))
  useEffect(() => {
    const g = ref.current!.getContext('2d')!
    const dark = night ? 0.8 : 0
    const x = w >> 1
    const y = h - (roof ? 16 : 14)
    let frame = 0
    let last = -1e9
    const loop = (now: number) => {
      if (!still) frame = requestAnimationFrame(loop)
      if (now - last < 80) return
      last = now
      const t = still ? 0 : now / 1000
      const r = (c: string, a: number, b: number, e: number, f: number) => { g.fillStyle = c; g.fillRect(a, b, e, f) }
      r('#7fb45a', 0, 0, w, h)
      for (let i = 0; i < w; i += 16) for (let j = 0; j < h; j += 16) if ((i + j) % 32) r('#7bb057', i, j, 16, 16)
      if (roof) { r('#2b1410', 0, y - 1, w, 8); r('#8f3f34', 0, y, w, 6); r('#b9604f', 0, y, w, 1); r('#efe2c4', 0, y + 7, w, h) }
      else if (spec.place === 'road') { r('#cfc5b0', 0, h - 9, w, 9); r('#a89d86', 0, h - 9, w, 1) }
      else { r('#d9c8a0', 0, h - 9, w, 9); r('#bda97c', 0, h - 9, w, 1) }
      drawOutdoorSign(g, x, y, spec, t, dark, still)
      if (night) {
        // The dark, with holes where its lamps are
        g.drawImage(paint(w, h, (px, q) => {
          px(0, 0, w, h, 'rgba(16,20,58,0.62)')
          q.globalCompositeOperation = 'destination-out'
          for (const l of signLamps(spec, x, y, dark)) {
            const c = q.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r)
            c.addColorStop(0, `rgba(0,0,0,${l.a ?? 1})`)
            c.addColorStop(1, 'rgba(0,0,0,0)')
            q.fillStyle = c
            q.fillRect(0, 0, w, h)
          }
        }), 0, 0)
        drawSignGlow(g, x, y, spec, t, dark, still)
      }
    }
    loop(performance.now())
    return () => cancelAnimationFrame(frame)
  }, [JSON.stringify(spec), night, still, w, h])
  return <div className="c-stage" ref={box}><canvas ref={ref} width={w} height={h} className="o-pic" style={{ width: (w * k) / dpr, height: (h * k) / dpr }} role="img" aria-label={`The sign: ${signText(spec).text}`} /></div>
}

const firstAt = (at: SignPlace): Sign => (at === 'path' ? FREE_SIGN : { ...FREE_SIGN, shape: at === 'roof' ? 'letters' : 'slab', style: 'rustic' })

export function SignEditor({ state, onBack }: { state: OfficeState; onBack: () => void }) {
  const [at, setAt] = useState<SignPlace>('path')
  const [drafts, setDrafts] = useState<Partial<Record<SignPlace, Sign>>>({})
  const [night, setNight] = useState(false)
  const said = state.sign?.text ?? ''
  const [text, setText] = useState(said)
  const [busy, setBusy] = useState(false)
  const now = state.sign?.[at]
  const sign = drafts[at] ?? now ?? firstAt(at)
  const change = (p: Partial<Sign>) => setDrafts({ ...drafts, [at]: { ...sign, ...p } })
  const spec = (s: Sign, p = at): SignSpec => ({ ...s, place: p, text: text.trim() || state.name, tier: state.tier })
  const shown = signText(spec(sign))
  const cost = swapCost(signPrice(now), signPrice(sign))
  const poor = cost > state.funds
  const standing = now ?? (at === 'path' ? FREE_SIGN : null)
  const sameSign = !!standing && (['shape', 'style', 'lettering', 'light', 'glow'] as const).every((k) => standing[k] === sign[k])
  const same = sameSign && text.trim() === said
  const others = PLACE.filter(([p]) => p !== at && state.sign?.[p]).length
  const run = async (job: () => Promise<unknown>) => { setBusy(true); try { await job(); setDrafts({ ...drafts, [at]: undefined }) } catch (e) { oops(e) } finally { setBusy(false) } }
  const save = () => run(async () => {
    if (text.trim() !== said) await api.office.signText(state.id, text.trim())
    if (!sameSign) await api.office.sign(state.id, at, sign)
  })
  const shapes = SIGN_SHAPES.filter((s) => SIGN_PLACES[s].includes(at))
  const choice = <V extends string>(label: string, all: V[], names: Record<V, string>, value: V, onPick: (v: V) => void) => (
    <div className="c-field"><span>{label}</span><div className="c-chips" role="radiogroup" aria-label={label} onKeyDown={arrows}>{all.map((v) => <button key={v} className="c-chip" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onPick(v)}>{names[v]}</button>)}</div></div>
  )
  return (
    <Sub title="The sign outside" onBack={onBack}>
      <div className="c-tabs"><Tabs label="Where" value={at} all={PLACE} onPick={setAt} /></div>
      <div className="c-view">
        <SignView spec={spec(sign)} night={night} />
        <Btn aria-pressed={night} onClick={() => setNight(!night)}>{night ? 'Night' : 'Day'}</Btn>
      </div>
      <label className="c-field">
        <span>What it says</span>
        <input className="o-field" spellCheck={false} maxLength={SIGN_TEXT} value={text} placeholder={state.name} onChange={(e) => setText(e.target.value)} />
        <small className={shown.cut ? 'o-bad' : 'o-dim'} role="status">{shown.cut ? `Too long for this sign. It says “${shown.text}”.` : `${text.trim() ? '' : 'Empty: your studio’s name. '}${shown.scrolls ? 'The text moves along. ' : ''}${others ? 'All your signs say the same.' : ''}`}</small>
      </label>
      <div className="c-field"><span>Shape</span>
        <div className="c-shapes" role="radiogroup" aria-label="Shape" onKeyDown={arrows}>
          {shapes.map((shape) => {
            const s: Sign = { ...sign, shape, style: sign.style ?? (shape === 'board' ? null : 'rustic') }
            const p = spec({ ...s, light: 'none' })
            const { w, h } = signSize(p)
            return (
              <button key={shape} role="radio" aria-checked={shape === sign.shape} tabIndex={shape === sign.shape ? 0 : -1} onClick={() => change(s)}>
                <LatePic id={`sign ${JSON.stringify(p)}`} box={[96, 52]} make={() => paint(w + 2, h + 2, (_, g) => drawOutdoorSign(g, 1 + (w >> 1), h + 1, p, 0, 0, true))} />
                <b>{SHAPE[shape]}</b>
                <Price n={signPrice(s)} funds={state.funds + signPrice(now)} />
              </button>
            )
          })}
        </div>
      </div>
      <div className="c-field"><span>Material: {sign.style ? STYLE[sign.style].name : 'the free board'}</span>
        <Strip label="Material" value={sign.style ?? ''} onPick={(v) => change({ style: v || null })} all={[...(sign.shape === 'board' ? [['', 'The free board', null] as const] : []), ...STYLES.map((s) => [s.id, s.name, s] as const)].map(([id, name, s]) => {
          const p = spec({ ...sign, shape: 'board', style: id || null, lettering: 'pixel', light: 'none' }, 'path')
          const mini = { ...p, text: 'Aa' }
          const { w, h } = signSize(mini)
          return { id, name: s ? `${name}, ${short(signPrice({ shape: sign.shape, style: id }))}` : name, pic: <LatePic id={`mini ${id}`} box={[50, 40]} make={() => paint(w + 2, h + 2, (_, g) => drawOutdoorSign(g, 1 + (w >> 1), h + 1, mini, 0, 0, true))} /> }
        })} />
      </div>
      {choice('Lettering', SIGN_LETTERINGS, LETTERING, sign.lettering, (lettering) => change({ lettering }))}
      {choice('Light', SIGN_LIGHTS, LIGHT, sign.light, (light) => { change({ light }); if (light !== 'none') setNight(true) })}
      {(sign.light !== 'none' || sign.shape === 'marquee' || sign.shape === 'display') && <Dots label="Colour of the light" all={SIGN_GLOWS} value={sign.glow} onPick={(glow) => change({ glow })} />}
      <div className="o-foot o-till">
        <Btn look="go" icon={cost > 0 ? 'coin' : undefined} disabled={same || poor || busy} onClick={() => void save()}>{same ? 'It’s up' : cost === 0 ? 'Put it up for free' : doFor('Put it up', cost)}</Btn>
        {now && <Btn disabled={busy} onClick={() => void run(() => api.office.sign(state.id, at, null))}>{doFor('Take it down', swapCost(signPrice(now), 0))}</Btn>}
        <span className={poor ? 'o-bad' : 'o-dim'} role="status">{poor ? `${short(cost - state.funds)} more than there is in the safe.` : same ? 'New text, letters and light are always free.' : 'Nothing is changed yet.'}</span>
      </div>
    </Sub>
  )
}

/** Colours to choose one of. */
function Dots({ label, all, value, onPick }: { label: string; all: readonly { name: string; color: string }[]; value: number; onPick: (n: number) => void }) {
  return (
    <div className="c-field"><span>{label}: {all[value]?.name.toLowerCase()}</span>
      <div className="c-colours" role="radiogroup" aria-label={label} onKeyDown={arrows}>
        {all.map((c, i) => <button key={c.name} role="radio" aria-checked={i === value} tabIndex={i === value ? 0 : -1} aria-label={c.name} title={c.name} style={{ background: c.color }} onClick={() => onPick(i)} />)}
      </div>
    </div>
  )
}

/* ---------- The house from outside ---------- */

/** The house around its door, with the roof above it. */
const housePic = (id: HouseFront, tier: number): HTMLCanvasElement => paint(100, 74, (px, g) => {
  const f = floorOfTier(tier)
  const left = f.x * T - 14
  px(0, 0, 100, 74, '#7fb45a')
  px(18, 14, 82, 40, '#efe2c4')
  px(18, 40, 82, 14, '#c49a62')
  g.save()
  g.beginPath(); g.rect(0, 0, 100, 54); g.clip()
  g.translate(-left, 10 - (f.y * T - WALL_H - 7))
  drawHouseEdge(g, id, tier)
  g.restore()
  g.save()
  g.beginPath(); g.rect(4, 50, 96, 24); g.clip()
  const front = makeHouseFront(id, tier)
  g.translate(4 + 50 - DOOR.x, 70 - DOOR.y)
  g.drawImage(front.img, front.x, front.y)
  drawDoor(g, 0)
  g.restore()
})

export function FrontPicker({ state, onBack }: { state: OfficeState; onBack: () => void }) {
  const now = state.front ?? { id: 'brick' as HouseFront, own: ['brick' as HouseFront] }
  const [id, setId] = useState(now.id)
  const own = now.own.includes(id)
  const cost = own ? 0 : FRONT_PRICES[id]
  const poor = cost > state.funds
  const name = HOUSE_FRONTS.find((f) => f.id === id)!.name
  return (
    <Sub title="The house from outside" onBack={onBack}>
      <p className="o-dim">For the roof edge, the side walls and the front. What you paid for once stays yours.</p>
      <div className="c-shapes wide" role="radiogroup" aria-label="House front" onKeyDown={arrows}>
        {HOUSE_FRONTS.map((f) => (
          <button key={f.id} role="radio" aria-checked={f.id === id} tabIndex={f.id === id ? 0 : -1} onClick={() => setId(f.id)}>
            <LatePic id={`front ${f.id} ${state.tier}`} box={[100, 74]} make={() => housePic(f.id, state.tier)} />
            <b>{f.name}</b>
            {now.own.includes(f.id) ? <span className="o-price o-dim">{f.id === now.id ? 'In use' : 'Yours'}</span> : <Price n={FRONT_PRICES[f.id]} funds={state.funds} />}
          </button>
        ))}
      </div>
      <div className="o-foot o-till">
        <Btn look="go" icon={cost ? 'coin' : undefined} disabled={id === now.id || poor} onClick={() => api.office.front(state.id, id).catch(oops)}>{id === now.id ? 'In use' : own ? 'Use it' : `Buy for ${short(cost)}`}</Btn>
        <span className={poor ? 'o-bad' : 'o-dim'} role="status">{poor ? `${short(cost - state.funds)} more than there is in the safe.` : id === now.id ? '' : `${name}: nothing is ${own ? 'changed' : 'bought'} yet.`}</span>
      </div>
    </Sub>
  )
}

/* ---------- The car park ---------- */

/** A parking space and a half of it, with that ground and those lines. */
const lotPic = (lot: Pick<Lot, 'surface' | 'marking' | 'paint'>): HTMLCanvasElement => paint(80, 46, (px, g) => {
  // As the plain car park is, which paintLot leaves as it was.
  px(0, 0, 80, 46, '#6b6d78')
  for (const x of [24, 54]) px(x, 0, 2, 44, LOT_PAINTS[0].color)
  g.translate(-(SPACES[2] - 40), -OUT.park)
  paintLot(px, { ...NO_LOT, ...lot })
})

export function LotEditor({ state, onBack, onFind }: { state: OfficeState; onBack: () => void; /** Look for this in the shop. */ onFind: (words: string) => void }) {
  const lot = state.lot ?? NO_LOT
  const next = LOT_LEVELS[lot.level + 1]
  const [look, setLook] = useState<Pick<Lot, 'surface' | 'marking' | 'paint'>>(lot)
  const cost = (lot.surfaces.includes(look.surface) ? 0 : SURFACES.find((s) => s.id === look.surface)!.price) + (lot.markings.includes(look.marking) ? 0 : MARKINGS.find((m) => m.id === look.marking)!.price)
  const poor = cost > state.funds
  const same = look.surface === lot.surface && look.marking === lot.marking && look.paint === lot.paint
  const signs = useMemo(() => state.items.filter((p) => isBaySign(p.item)).sort((a, b) => a.x - b.x), [state.items])
  const people: [string, string][] = [[YOU, 'You'], [MANAGER, 'Claude'], ...state.workers.map((w): [string, string] => [w.id, w.name]), [VISITORS, 'Visitors']]
  const cards = <V extends string>(label: string, all: { id: V; name: string; price: number }[], own: V[], value: V, as: (v: V) => Pick<Lot, 'surface' | 'marking' | 'paint'>, onPick: (v: V) => void) => (
    <div className="c-field"><span>{label}</span>
      <div className="c-shapes" role="radiogroup" aria-label={label} onKeyDown={arrows}>
        {all.map((x) => (
          <button key={x.id} role="radio" aria-checked={x.id === value} tabIndex={x.id === value ? 0 : -1} onClick={() => onPick(x.id)}>
            <LatePic id={`lot ${Object.values(as(x.id)).join(' ')}`} box={[80, 46]} make={() => lotPic(as(x.id))} />
            <b>{x.name}</b>
            {own.includes(x.id) ? <span className="o-price o-dim">Yours</span> : <Price n={x.price} funds={state.funds} />}
          </button>
        ))}
      </div>
    </div>
  )
  const { used, room } = roomOutside('parking', state.items, state.tier, state.lot)
  return (
    <Sub title="The car park" onBack={onBack}>
      <section>
        <p><b>{LOT_LEVELS[lot.level].name}</b>, with {used} of {room} things on it.</p>
        {next ? (
          <div className="o-offer">
            <div>
              <b className="o-text">{next.name}</b>
              <p className="o-dim">{['', 'Clean kerbs, green islands at both ends', 'An arch of its own over the way in, lights in the kerb', 'A shining floor, and a turntable that shows a car of your choice'][lot.level + 1]}. Room for {next.things} things.</p>
              <Sure ask={`Make it a ${next.name.toLowerCase()} for ${short(next.price)}?`} yes="Build it" onYes={() => api.office.lotLevel(state.id).catch(oops)}>
                {(ask) => <Btn look="go" icon="coin" disabled={state.funds < next.price} onClick={ask}>Build it for {short(next.price)}</Btn>}
              </Sure>
              {state.funds < next.price && <small className="o-bad">{short(next.price - state.funds)} more than there is in the safe.</small>}
            </div>
          </div>
        ) : <p className="o-dim">There’s no better car park than this one.</p>}
      </section>
      {lot.level >= SHOWROOM && <Turntable state={state} lot={lot} />}
      {cards('Ground', SURFACES, lot.surfaces, look.surface, (surface) => ({ surface, marking: look.marking, paint: look.paint }), (surface) => setLook({ ...look, surface }))}
      {cards('Markings', MARKINGS, lot.markings, look.marking, (marking) => ({ surface: look.surface, marking, paint: look.paint }), (marking) => setLook({ ...look, marking }))}
      <Dots label="Paint" all={LOT_PAINTS} value={look.paint} onPick={(p) => setLook({ ...look, paint: p })} />
      <section>
        <h3 className="o-text">Who parks where</h3>
        {signs.length ? signs.map((s, i) => (
          <label className="o-label" key={s.id}>
            Sign {i + 1}
            <Pick value={lot.bays[s.id] ?? ''} title={ITEM[s.item].name} onChange={(e) => api.office.bay(state.id, s.id, e.target.value || null).catch(oops)}>
              <option value="">Anybody</option>
              {people.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </Pick>
          </label>
        )) : <div className="c-none"><p className="o-dim">A bay sign at the head of a space keeps it for somebody.</p><Btn onClick={() => onFind('bay sign')}>Show bay signs</Btn></div>}
        {signs.length > 1 && <p className="o-dim">Counted from the left.</p>}
      </section>
      <div className="o-foot o-till">
        <Btn look="go" icon={cost ? 'coin' : undefined} disabled={same || poor} onClick={() => api.office.lotLook(state.id, { surface: look.surface, marking: look.marking, paint: look.paint }).catch(oops)}>{same ? 'In use' : cost ? `Buy for ${short(cost)}` : 'Use it'}</Btn>
        <span className={poor ? 'o-bad' : 'o-dim'} role="status">{poor ? `${short(cost - state.funds)} more than there is in the safe.` : same ? 'Paint is always free.' : 'Nothing is changed yet.'}</span>
      </div>
    </Sub>
  )
}

function Turntable({ state, lot }: { state: OfficeState; lot: Lot }) {
  const show = lot.show ?? { model: CARS[0].id, color: 0 }
  const set = (v: Lot['show']) => api.office.lotShow(state.id, v).catch(oops)
  const i = CARS.findIndex((c) => c.id === show.model)
  const m = CAR[show.model!] ?? CARS[0]
  return (
    <section>
      <h3 className="o-text">On the turntable</h3>
      {lot.show ? (
        <div className="c-show">
          <LatePic id={`show ${m.id} ${show.color}`} box={[120, 80]} make={() => paint(60, 40, (_, g) => drawCar(g, 30, 37, 'left', { kind: m.kind, color: show.color, extra: 'none', model: m.id }))} />
          <div>
            <Stepper label="Car" value={m.name} onStep={(by) => void set({ ...show, model: CARS[(i + by + CARS.length) % CARS.length].id })} />
            <Stepper label="Colour" value={`${(show.color % CAR_COLORS.length) + 1} of ${CAR_COLORS.length}`} onStep={(by) => void set({ ...show, color: (show.color + by + CAR_COLORS.length) % CAR_COLORS.length })} />
            <Btn onClick={() => void set(null)}>Leave it empty</Btn>
          </div>
        </div>
      ) : <Btn onClick={() => void set(show)}>Show a car</Btn>}
    </section>
  )
}

/** On top of the garden and the car park: how much there's room for. */
export function Room({ state, place, children }: { state: OfficeState; place: 'out' | 'parking'; children?: ReactNode }) {
  const { used, room } = roomOutside(place, state.items, state.tier, state.lot)
  const full = used >= room
  return (
    <div className="c-room">
      <p className={full ? 'o-bad' : 'o-dim'}>{Math.ceil(used)} of {room} things {place === 'out' ? 'in the garden' : 'in the car park'}{place === 'out' && used > 0 ? '. Fences and flat things take a quarter' : ''}.</p>
      {children}
    </div>
  )
}

/* ---------- A photo ---------- */

export function PhotoPage({ state, onBack }: { state: OfficeState; onBack: () => void }) {
  const { sim } = useOffice()
  const [whole, setWhole] = useState(true)
  const [taken, setTaken] = useState(0)
  const [photo, setPhoto] = useState<{ blob: Blob; w: number; h: number } | null>(null)
  const view = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!sim) return
    let gone = false
    const c = sim.photo(whole)
    c.className = 'c-photo'
    c.setAttribute('role', 'img')
    c.setAttribute('aria-label', 'The studio from above')
    view.current!.replaceChildren(c)
    c.toBlob((blob) => { if (blob && !gone) setPhoto({ blob, w: c.width, h: c.height }) })
    return () => { gone = true }
  }, [sim, whole, taken])
  const save = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(photo!.blob)
    a.download = `${(state.name || 'studio').replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'studio'}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': photo!.blob })])
      useApp.getState().showToast('The photo is on the clipboard', 'info')
    } catch (e) { oops(e) }
  }
  return (
    <Sub title="A photo of the studio" onBack={onBack}>
      <p className="o-dim">The way it looks right now, without buttons. What people are saying and working on isn’t in it.</p>
      <div className="c-chips" role="radiogroup" aria-label="What’s in the photo" onKeyDown={arrows}>
        {([[true, 'The whole place'], [false, 'This view']] as const).map(([v, text]) => <button key={text} className="c-chip" role="radio" aria-checked={v === whole} tabIndex={v === whole ? 0 : -1} onClick={() => setWhole(v)}>{text}</button>)}
      </div>
      <div ref={view} />
      <p className="o-dim">{photo && `${photo.w} by ${photo.h} pixels`}</p>
      <div className="o-foot o-till">
        <Btn look="go" disabled={!photo} onClick={save}>Save it</Btn>
        <Btn disabled={!photo} onClick={() => void copy()}>Copy</Btn>
        <Btn onClick={() => setTaken(taken + 1)}>Take it again</Btn>
      </div>
    </Sub>
  )
}

/* ---------- The building ---------- */

/** The building itself: a larger one, and what's on its walls and floor. `children` come in between. */
export function House({ state, children }: { state: OfficeState; children?: ReactNode }) {
  const b = BUILDINGS[state.tier]
  const next = BUILDINGS[state.tier + 1]
  const { sim } = useOffice()
  /** What's being looked at in the office, and isn't there yet. */
  const [trial, setTrial] = useState<{ what: 'wall' | 'floor'; n: number } | null>(null)
  const pick = (what: 'wall' | 'floor', n: number) => setTrial(n === state[what] ? null : { what, n })
  useEffect(() => {
    if (!sim || !trial) return
    sim.tryOn(trial.what, trial.n)
    return () => sim.tryOn(trial.what, null)
  }, [sim, trial])
  // It's really there now.
  useEffect(() => setTrial((t) => (t && state[t.what] === t.n ? null : t)), [state.wall, state.floor])
  const tried = trial && { ...(trial.what === 'wall' ? WALLS : FLOORS)[trial.n], own: (trial.what === 'wall' ? state.ownWalls : state.ownFloors).includes(trial.n) }
  const poor = !!tried && !tried.own && tried.price > state.funds
  const list = (what: 'wall' | 'floor', all: { name: string; price: number }[], own: number[], now: number) => (
    <div className="o-shop">
      {all.map((x, n) => {
        const on = trial?.what === what ? trial.n === n : n === now
        return (
          <div key={x.name} className={`o-ware ${on ? 'on' : ''}`}>
            <button aria-pressed={on} onClick={() => pick(what, n)}>
              <Swatch what={what} n={n} box={[88, 80]} />
              <b>{x.name}</b>
              {own.includes(n) ? <span className="o-price o-dim">{n === now ? 'In use' : 'Yours'}</span> : <Price n={x.price} funds={state.funds} />}
            </button>
          </div>
        )
      })}
    </div>
  )
  return (
    <>
      <section>
        <h3 className="o-text">{b.name}</h3>
        <p>{b.w} by {b.h} tiles, room for {b.staff} people. Rent and power cost {short(b.upkeep)} per day (24 h), {eachText(b.upkeep, state)}.</p>
        {next ? (
          <div className="o-offer">
            <Ico name="home" scale={2} />
            <div>
              <b className="o-text">{next.name}</b>
              <p className="o-dim">{next.w} by {next.h} tiles, {next.staff} people, {short(next.upkeep)} a day. Everything you own moves with you.</p>
              <Sure ask={`Move to the ${next.name.toLowerCase()} for ${short(next.price)}?`} yes="Move" onYes={() => api.office.expand(state.id).catch(oops)}>
                {(ask) => <Btn look="go" disabled={state.funds < next.price} onClick={ask}>Move in for {short(next.price)}</Btn>}
              </Sure>
            </div>
          </div>
        ) : <p className="o-dim">This is the biggest building there is.</p>}
      </section>
      {children}
      <section><h3 className="o-text">Wallpaper</h3>{list('wall', WALLS, state.ownWalls, state.wall)}</section>
      <section><h3 className="o-text">Floor</h3>{list('floor', FLOORS, state.ownFloors, state.floor)}</section>
      {trial && tried && (
        <div className="o-foot o-till">
          <Btn look="go" icon={tried.own ? undefined : 'coin'} disabled={poor} onClick={() => api.office.decorate(state.id, trial.what, trial.n).catch(oops)}>{tried.own ? 'Use it' : `Buy for ${short(tried.price)}`}</Btn>
          <Btn onClick={() => setTrial(null)}>Put back</Btn>
          <span className={poor ? 'o-bad' : 'o-dim'} role="status">{poor ? `There’s only ${short(state.funds)} in the safe.` : `${tried.name}: you’re only trying it. ${tried.own ? 'It’s yours already.' : 'Nothing is bought yet.'}`}</span>
        </div>
      )}
    </>
  )
}
