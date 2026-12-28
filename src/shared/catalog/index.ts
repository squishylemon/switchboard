/** The catalogue: every family in each of its styles, as items like the ones in office.ts. How they look is in renderer/src/office/crafted.ts. */
import type { Item } from '../office.ts'
import { FAMILIES, FAMILY, NAMES } from './families.ts'
import { STYLE } from './styles.ts'
import type { Family, Style } from './types.ts'

const own = <T>(all: Record<string, T>, id: string): T | undefined => (Object.hasOwn(all, id) ? all[id] : undefined)

/** For what this version doesn't know. */
export const PLAIN_STYLE: Style = { id: '', name: 'Plain', factor: 1, materials: { main: '#b9a98c', second: '#d8cbb0', trim: '#8a7a60', accent: '#8a7a60' }, details: {} }

/** The family and the style in an item's id; without the ones that this version doesn't know. */
export function partsOf(id: string): { family?: Family; style?: Style } {
  const dot = id.indexOf('.')
  return dot < 0 ? {} : { family: own(FAMILY, id.slice(0, dot)), style: own(STYLE, id.slice(dot + 1)) }
}

/** Belongs in the garden or the car park. */
export const isOutside = (id: string): boolean => ['out', 'parking'].includes(partsOf(id).family?.place ?? '')

const kindOf = (f: Family): Item['kind'] => (f.place === 'in' ? f.kind : f.place === 'out' ? 'garden' : f.place)
/** Everything but the price and the name, which come from the style too. */
const shapeOf = (f: Family) => ({ kind: kindOf(f), w: f.w, h: f.h, ...(f.turns && { turns: f.turns }), ...(f.quarter && { quarter: f.quarter }) })

/** What the shop sells of it, inside and outside. */
export const CATALOG: Item[] = FAMILIES.flatMap((f) => f.styles.flatMap((id): Item[] => {
  const s = own(STYLE, id)
  if (!s) return []
  const note = f.note ?? s.note
  const item = `${f.id}.${id}`
  return [{ id: item, name: NAMES[item] ?? `${s.name} ${f.name}`, ...shapeOf(f), price: Math.max(1, Math.round((f.price * s.factor) / 1000)) * 1000, ...(f.gives && { gives: f.gives }), ...(note && { note }) }]
}))

const strangers = new Map<string, Item>()
/** Stands for an item this version doesn't know, from a file that a later one wrote. It stays where it is and can't be sold, so that nothing is lost. */
export function strangerOf(id: string): Item {
  let it = strangers.get(id)
  if (!it) {
    const { family } = partsOf(id)
    it = { id, name: 'Thing from a newer version', kind: 'decor', w: 1, h: 1, ...(family && shapeOf(family)), price: 0, fixed: true, note: 'It stays as it is until Switchboard is up to date.' }
    strangers.set(id, it)
  }
  return it
}
