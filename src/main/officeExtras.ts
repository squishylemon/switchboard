// What the player makes of the studio besides its furniture: signs, the house front, the car park, plaques,
// favourites and pets. Every price and every limit is checked here, whatever the window sent.
import { randomUUID } from 'node:crypto'
import { partsOf } from '../shared/catalog'
import { STYLES } from '../shared/catalog/styles'
import { cantPlace, findSpot, ITEM, MANAGER, SELL, YOU, type Placed } from '../shared/office'
import { hasNeck, PAT_EVERY, PAT_FUN, PATS_A_HEART, HEARTS, PET_NAME, PET_ROOM, PETS, petsOf, STUDIO_CAT, WEAR, type Pet, type PetBond, type PetKind, type PetSlot } from '../shared/pets'
import {
  findOutside, FREE_SIGN, FRONT_PRICES, isBaySign, isCar, LOT_LEVELS, LOT_PAINTS, MARKINGS, NO_LOT, placeOf, SET, setsOf, SIGN_LETTERINGS, SIGN_LIGHTS, SIGN_PLACES, SIGN_TEXT, signPrice, SURFACES, swapCost, VISITORS,
  type Front, type HouseFront, type Lot, type Sign, type SignPlace, type Signs
} from '../shared/plot'
import { words } from './officeCheck'
import type { Saved } from './officeSave'

const KEEP_FAVOURITES = 2000
const PLACES: SignPlace[] = ['path', 'roof', 'road']
const below = (v: unknown, max: number): number => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < max ? (v as number) : 0)
const notForSale = (): Error => new Error('That isn’t for sale.')

/** What Office lends it. */
interface Till {
  data(): Saved
  /** Throws when there isn't enough in the safe. */
  spend(n: number, what: string): void
  refund(n: number): void
  news(text: string): void
  changed(): void
}

export class Extras {
  /** When each worker last had fun with a pet. */
  private cheered = new Map<string, number>()
  constructor(private o: Till) {}

  /** Pay the difference, or get some of it back. */
  private swap(from: number, to: number, what: string): void {
    const n = swapCost(from, to)
    if (n > 0) this.o.spend(n, what)
    else if (n) this.o.refund(-n)
  }

  /* ---------- The sign ---------- */

  /** Put up a sign, change it, or take it down (null; on the path the free board is back). */
  sign(place: unknown, raw: unknown): void {
    const d = this.o.data()
    if (!PLACES.includes(place as SignPlace)) throw new Error('No sign fits there.')
    const at = place as SignPlace
    const all: Signs = { text: '', ...d.sign }
    const v = raw as Partial<Sign> | null
    let sign: Sign | undefined
    if (v !== null) {
      if (!Object.hasOwn(SIGN_PLACES, String(v?.shape)) || !SIGN_PLACES[v!.shape!].includes(at)) throw new Error('No sign like that fits there.')
      const style = STYLES.find((s) => s.id === v!.style)?.id ?? null
      if (!style && v!.shape !== 'board') throw new Error('Pick a style for the sign.')
      sign = { shape: v!.shape!, style, lettering: SIGN_LETTERINGS.includes(v!.lettering!) ? v!.lettering! : FREE_SIGN.lettering, light: SIGN_LIGHTS.includes(v!.light!) ? v!.light! : FREE_SIGN.light, glow: below(v!.glow, 8) }
    }
    this.swap(signPrice(all[at]), signPrice(sign), 'The sign')
    const { [at]: _was, ...rest } = all
    d.sign = { ...rest, ...(sign && { [at]: sign }) } as Signs
    this.o.changed()
  }

  /** What all signs say. Empty: the studio's name. */
  signText(text: unknown): void {
    const d = this.o.data()
    d.sign = { ...d.sign, text: words(text, SIGN_TEXT) }
    this.o.changed()
  }

  /* ---------- The house and the car park ---------- */

  front(id: unknown): void {
    const d = this.o.data()
    if (!Object.hasOwn(FRONT_PRICES, String(id))) throw notForSale()
    const now: Front = d.front ?? { id: 'brick', own: ['brick'] }
    const next = id as HouseFront
    if (!now.own.includes(next)) this.o.spend(FRONT_PRICES[next], 'That front')
    d.front = { id: next, own: [...new Set([...now.own, next])] }
    this.o.changed()
  }

  lotLevel(): void {
    const d = this.o.data()
    const lot = d.lot ?? NO_LOT
    const next = LOT_LEVELS[lot.level + 1]
    if (!next) throw new Error('There’s no better car park than this one.')
    this.o.spend(next.price, `The ${next.name.toLowerCase()}`)
    d.lot = { ...lot, level: lot.level + 1 }
    // The turntable needs its place.
    this.makeRoom((p) => placeOf(p.item) === 'parking', 'The turntable')
    this.o.news(`The car park is better now: ${next.name}`)
    this.o.changed()
  }

  /** Surface, markings and their colour. What's paid for can be swapped for free. */
  lotLook(raw: unknown): void {
    const d = this.o.data()
    const v = (raw ?? {}) as Partial<Lot>
    const lot: Lot = { ...(d.lot ?? NO_LOT) }
    let cost = 0
    if (v.surface !== undefined) {
      const s = SURFACES.find((x) => x.id === v.surface)
      if (!s) throw notForSale()
      if (!lot.surfaces.includes(s.id)) { cost += s.price; lot.surfaces = [...lot.surfaces, s.id] }
      lot.surface = s.id
    }
    if (v.marking !== undefined) {
      const m = MARKINGS.find((x) => x.id === v.marking)
      if (!m) throw notForSale()
      if (!lot.markings.includes(m.id)) { cost += m.price; lot.markings = [...lot.markings, m.id] }
      lot.marking = m.id
    }
    if (v.paint !== undefined) lot.paint = below(v.paint, LOT_PAINTS.length)
    if (cost) this.o.spend(cost, 'That')
    d.lot = lot
    this.o.changed()
  }

  /** The car on the showroom's turntable. */
  lotShow(raw: unknown): void {
    const d = this.o.data()
    const lot = d.lot ?? NO_LOT
    if (lot.level < LOT_LEVELS.length - 1) throw new Error('The car park has no turntable yet.')
    const v = raw as Lot['show']
    if (v !== null && !isCar(v?.model)) throw new Error('There’s no car like that.')
    d.lot = { ...lot, show: v && { model: v.model, color: below(v.color, 30) } }
    this.o.changed()
  }

  /** Whose space a bay sign stands at. */
  bay(id: unknown, who: unknown): void {
    const d = this.o.data()
    if (!d.items.some((p) => p.id === id && isBaySign(p.item))) throw new Error('That sign isn’t there any more.')
    const { [id as string]: _was, ...bays } = (d.lot ?? NO_LOT).bays
    if (who !== null) {
      if (![YOU, MANAGER, VISITORS].includes(who as string) && !d.workers.some((w) => w.id === who)) throw new Error('They don’t work here.')
      // One space each. Visitors can have as many as there are signs.
      if (who !== VISITORS) for (const k of Object.keys(bays)) if (bays[k] === who) delete bays[k]
      bays[id as string] = who as string
    }
    d.lot = { ...(d.lot ?? NO_LOT), bays }
    this.o.changed()
  }

  /* ---------- Things ---------- */

  /** The same thing in another style. */
  restyle(id: unknown, style: unknown): void {
    const d = this.o.data()
    const p = d.items.find((i) => i.id === id)
    if (!p) throw new Error('That isn’t there any more.')
    const { family } = partsOf(p.item)
    const next = `${family?.id}.${String(style)}`
    if (!family || !Object.hasOwn(ITEM, p.item) || !Object.hasOwn(ITEM, next)) throw new Error('It doesn’t come in that style.')
    if (next === p.item) return
    this.swap(ITEM[p.item].price, ITEM[next].price, ITEM[next].name)
    p.item = next
    this.o.changed()
  }

  /** The plaque for eight different things in one style, once for each. */
  plaque(style: unknown): Placed {
    const d = this.o.data()
    const n = STYLES.findIndex((s) => s.id === style)
    if (n < 0) throw new Error('There’s no plaque for that.')
    if (d.plaques?.includes(STYLES[n].id)) throw new Error('That plaque is yours already.')
    const have = setsOf(d.items)[STYLES[n].id]?.length ?? 0
    if (have < SET) throw new Error(`The plaque is for ${SET} different things in this style. The studio has ${have}.`)
    const at = findSpot('plaque', d.items, d.tier)
    if (!at) throw new Error('There’s no room on the wall for the plaque. Move something first.')
    const p: Placed = { id: randomUUID().slice(0, 8), item: 'plaque', ...at, turn: 0, tint: n }
    d.items.push(p)
    d.plaques = [...(d.plaques ?? []), STYLES[n].id]
    this.o.news(`The studio earned the ${STYLES[n].name} plaque`)
    this.o.changed()
    return p
  }

  favourite(item: unknown, on: unknown): void {
    const d = this.o.data()
    if (typeof item !== 'string' || (on && !Object.hasOwn(ITEM, item))) throw notForSale()
    const others = (d.favourites ?? []).filter((i) => i !== item)
    d.favourites = on ? [...others, item].slice(-KEEP_FAVOURITES) : others
    this.o.changed()
  }

  /** What `which` picks and is in the way now moves to the nearest free place. Where there's none, it goes back to the shop for all it cost. */
  makeRoom(which: (p: Placed) => boolean, why: string): void {
    const d = this.o.data()
    const level = d.lot?.level ?? 0
    const all = d.items.filter((p) => which(p) && Object.hasOwn(ITEM, p.item))
    const stays = new Set(d.items.filter((p) => !all.includes(p)))
    const loose: Placed[] = []
    for (const p of all) if (cantPlace(p, [...stays], d.tier, p.id, level)) loose.push(p); else stays.add(p)
    const back: Placed[] = []
    for (const p of loose) {
      const at = findOutside(p, [...stays], d.tier, level)
      if (at) stays.add(Object.assign(p, at)); else back.push(p)
    }
    if (!back.length) return
    d.items = d.items.filter((p) => !back.includes(p))
    this.sold(back)
    this.o.refund(back.reduce((n, p) => n + ITEM[p.item].price, 0))
    this.o.news(`${why} needed the space, so ${back.length === 1 ? `the ${ITEM[back[0].item].name.toLowerCase()} went` : `${back.length} things outside went`} back to the shop for the full price`)
  }

  /** These are gone. */
  sold(items: Placed[]): void {
    const { lot } = this.o.data()
    if (lot) for (const p of items) delete lot.bays[p.id]
  }

  /** Where somebody parks, and what the pets make of them: for when they come back. */
  of(id: string): { bays: string[]; pets: Record<string, PetBond> } {
    const d = this.o.data()
    return { bays: Object.keys(d.lot?.bays ?? {}).filter((k) => d.lot!.bays[k] === id), pets: Object.fromEntries((d.pets ?? []).filter((p) => p.bonds[id]).map((p) => [p.id, p.bonds[id]])) }
  }

  /** Somebody is back: what `of` said, as far as it's still there. */
  returned(id: string, was: { bays: string[]; pets: Record<string, PetBond> }): void {
    const d = this.o.data()
    for (const k of was.bays) if (d.lot && !d.lot.bays[k] && d.items.some((i) => i.id === k)) d.lot.bays[k] = id
    for (const p of d.pets ?? []) if (was.pets[p.id]) p.bonds[id] = was.pets[p.id]
  }

  /** Somebody left the studio. */
  left(id: string): void {
    const d = this.o.data()
    if (d.lot) for (const k of Object.keys(d.lot.bays)) if (d.lot.bays[k] === id) delete d.lot.bays[k]
    for (const p of d.pets ?? []) delete p.bonds[id]
    this.cheered.delete(id)
  }

  /* ---------- Pets ---------- */

  /** The studio's cat gets its entry the first time something changes about it. */
  private petAt(id: unknown): Pet {
    const d = this.o.data()
    const p = petsOf(d).find((x) => x.id === id)
    if (!p) throw new Error('That pet isn’t here.')
    if (!d.pets?.includes(p)) d.pets = [p, ...(d.pets ?? [])]
    return p
  }

  private room(): void {
    const d = this.o.data()
    if (petsOf(d).filter((p) => !p.away).length >= PET_ROOM[d.tier]) throw new Error(`There’s room for ${PET_ROOM[d.tier]} pets here${d.tier < PET_ROOM.length - 1 ? ', and for more in a bigger building' : ''}.`)
  }

  adopt(raw: unknown): Pet {
    const d = this.o.data()
    const v = raw as Partial<Pet> | null
    if (!Object.hasOwn(PETS, String(v?.kind))) throw notForSale()
    const kind = v!.kind as PetKind
    this.room()
    const name = words(v!.name, PET_NAME)
    if (!name) throw new Error('Give it a name.')
    this.o.spend(PETS[kind].fee, `A ${PETS[kind].name.toLowerCase()}`)
    const p: Pet = { id: randomUUID().slice(0, 8), kind, coat: below(v!.coat, PETS[kind].coats), name, at: Date.now(), own: [], bonds: {} }
    d.pets = [...(d.pets ?? []), p]
    this.o.news(`${name} the ${PETS[kind].name.toLowerCase()} moved in`)
    this.o.changed()
    return p
  }

  /** Its name, coat and accessories, and whether it lives with a colleague. What it has to wear already is free to put on. */
  pet(id: unknown, raw: unknown): void {
    const v = (raw ?? {}) as Partial<Record<keyof Pet, unknown>>
    const p = this.petAt(id)
    const next: Pet = { ...p }
    if (v.name !== undefined) {
      const name = words(v.name, PET_NAME)
      if (!name) throw new Error('Give it a name.')
      next.name = name
    }
    if (v.coat !== undefined) next.coat = below(v.coat, PETS[p.kind]?.coats ?? 1)
    if (v.away === true && p.id === STUDIO_CAT) throw new Error('The studio’s cat stays here.')
    if (v.away === true) next.away = true
    else if (v.away === false && p.away) { this.room(); delete next.away }
    let cost = 0
    for (const slot of ['neck', 'head', 'back'] as PetSlot[]) {
      if (v[slot] === undefined) continue
      if (v[slot] === null) { delete next[slot]; continue }
      const w = WEAR.find((x) => x.slot === slot && x.id === v[slot])
      if (!w || (slot === 'neck' && !hasNeck(p.kind))) throw new Error('That doesn’t fit it.')
      if (!next.own.includes(w.id)) { cost += w.price; next.own = [...next.own, w.id] }
      Object.assign(next, { [slot]: w.id })
    }
    if (cost) this.o.spend(cost, 'That')
    const d = this.o.data()
    d.pets = d.pets!.map((x) => (x === p ? next : x))
    this.o.changed()
  }

  /** Somebody pats a pet. Says whether they got on better for it. */
  pat(id: unknown, who: unknown): boolean {
    const d = this.o.data()
    const w = d.workers.find((x) => x.id === who)
    if (!w && who !== YOU && who !== MANAGER) throw new Error('They don’t work here.')
    const by = who as string
    const p = this.petAt(id)
    const now = Date.now()
    const since = (t: number | undefined) => (t === undefined ? Infinity : Math.abs(now - t))
    if (w && since(this.cheered.get(by)) >= PAT_FUN.every) {
      this.cheered.set(by, now)
      w.fun = Math.min(100, w.fun + PAT_FUN.fun)
    }
    const was = p.bonds[by]
    const counts = since(was?.at) >= PAT_EVERY && (was?.n ?? 0) < HEARTS * PATS_A_HEART
    if (counts) p.bonds[by] = { n: (was?.n ?? 0) + 1, at: now }
    this.o.changed()
    return counts
  }

  /** Living animals are adopted and stay in the family. A robot can go back to the shop. */
  sellPet(id: unknown): void {
    const d = this.o.data()
    const p = d.pets?.find((x) => x.id === id)
    if (p?.kind !== 'robot') throw new Error('Only a robot can be sold. A pet can move to a colleague’s home.')
    d.pets = d.pets!.filter((x) => x !== p)
    this.o.refund(PETS.robot.fee * SELL)
    this.o.changed()
  }
}

/** What a file says about all of this. What this version doesn't know in it stays; what makes no sense goes. */
export function wholeExtras(raw: any): Pick<Saved, 'sign' | 'front' | 'lot' | 'pets' | 'favourites' | 'plaques'> {
  const is = (v: any): boolean => !!v && typeof v === 'object' && !Array.isArray(v)
  const texts = (v: any): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])
  const { sign, front, lot, pets } = raw
  const out: ReturnType<typeof wholeExtras> = { sign: undefined, front: undefined, lot: undefined, pets: undefined, favourites: undefined, plaques: undefined }
  if (is(sign)) {
    out.sign = { ...sign, text: typeof sign.text === 'string' ? sign.text : '' }
    for (const k of PLACES) if (!is(sign[k]) || !Object.hasOwn(SIGN_PLACES, String(sign[k].shape))) delete out.sign![k]
  }
  if (is(front) && Object.hasOwn(FRONT_PRICES, String(front.id))) out.front = { ...front, own: [...new Set(['brick', front.id, ...texts(front.own)])] as HouseFront[] }
  if (is(lot)) {
    out.lot = {
      ...NO_LOT, ...lot, level: below(lot.level, LOT_LEVELS.length), paint: below(lot.paint, LOT_PAINTS.length), bays: is(lot.bays) ? { ...lot.bays } : {}, show: is(lot.show) && isCar(lot.show.model) ? lot.show : null,
      surface: SURFACES.some((s) => s.id === lot.surface) ? lot.surface : 'tarmac', marking: MARKINGS.some((m) => m.id === lot.marking) ? lot.marking : 'lines',
      surfaces: [...new Set(['tarmac', ...texts(lot.surfaces)])], markings: [...new Set(['lines', ...texts(lot.markings)])]
    }
  }
  if (Array.isArray(pets)) out.pets = pets.filter((p) => is(p) && typeof p.id === 'string' && typeof p.kind === 'string').map((p) => ({ ...p, name: String(p.name ?? ''), own: texts(p.own), bonds: is(p.bonds) ? p.bonds : {} }))
  if (Array.isArray(raw.favourites)) out.favourites = texts(raw.favourites)
  if (Array.isArray(raw.plaques)) out.plaques = texts(raw.plaques)
  for (const k of Object.keys(out) as (keyof typeof out)[]) if (out[k] === undefined) delete out[k]
  return out
}
