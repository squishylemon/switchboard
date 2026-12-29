// "Auto decorate" for the garden: a few clusters of things with lawn between them, joined to the way by stepping stones.
// It only adds; what stands there stays.
import { cantPlace, dice, floorOf, FRONT, ITEM, sizeOf, type Placed } from './office.ts'
import { familyOf, findWay, PICNIC, placeOf, POND, roomOutside, treesOf, type Signs } from './plot.ts'
import { inStyle } from './score.ts'

type New = Omit<Placed, 'id'>
interface Bed { id: string; w: number; h: number; parts: { uses: string[]; x: number; y: number; turn?: number; must?: true }[] }

/** What stands together out there. */
const BEDS: Bed[] = [
  { id: 'table', w: 7, h: 4, parts: [{ uses: ['gardentable'], x: 2, y: 1, must: true }, { uses: ['parasol'], x: 5, y: 1 }, { uses: ['grill'], x: 0, y: 0 }, { uses: ['flowerbox'], x: 2, y: 3 }, { uses: ['gardenlantern', 'streetlamp'], x: 6, y: 3 }] },
  { id: 'fire', w: 8, h: 4, parts: [{ uses: ['firepit'], x: 3, y: 1, must: true }, { uses: ['gardenbench'], x: 0, y: 1, turn: 0, must: true }, { uses: ['gardenbench'], x: 6, y: 1, turn: 0 }, { uses: ['gardenlantern', 'streetlamp'], x: 0, y: 3 }, { uses: ['flowerbox'], x: 6, y: 3 }] },
  { id: 'beds', w: 8, h: 5, parts: [{ uses: ['greenhouse', 'shed'], x: 0, y: 0, must: true }, { uses: ['raisedbed', 'flowerbox'], x: 5, y: 0, must: true }, { uses: ['raisedbed', 'flowerbox'], x: 5, y: 3 }, { uses: ['birdhouse', 'gnome'], x: 0, y: 4 }] },
  { id: 'roof', w: 8, h: 6, parts: [{ uses: ['gazebo', 'pergola'], x: 2, y: 0, must: true }, { uses: ['flowerbox'], x: 2, y: 5 }, { uses: ['flowerbox'], x: 4, y: 5 }, { uses: ['gardenlantern', 'streetlamp'], x: 0, y: 4 }, { uses: ['gardenlantern', 'streetlamp'], x: 7, y: 4 }] },
  { id: 'fountain', w: 7, h: 5, parts: [{ uses: ['gardenfountain', 'gardenpond'], x: 2, y: 0, must: true }, { uses: ['gardenbench'], x: 2, y: 4, turn: 1 }, { uses: ['flowerbox'], x: 0, y: 3 }, { uses: ['gardenstatue', 'birdbath'], x: 6, y: 1 }, { uses: ['gardenlantern', 'streetlamp'], x: 6, y: 4 }] },
  { id: 'swing', w: 6, h: 3, parts: [{ uses: ['gardenswing'], x: 1, y: 0, must: true }, { uses: ['flowerbox'], x: 4, y: 2, must: true }, { uses: ['birdbath', 'gnome', 'birdhouse'], x: 0, y: 2 }] },
  { id: 'corner', w: 4, h: 3, parts: [{ uses: ['gardenbench'], x: 1, y: 0, turn: 0, must: true }, { uses: ['gardenlantern', 'streetlamp'], x: 0, y: 0, must: true }, { uses: ['birdbath', 'gnome', 'birdhouse'], x: 3, y: 1 }] }
]

export function* gardening(o: { items: Placed[]; tier: number; budget: number; seed: number; taste: string[]; signs?: Signs }): Generator<undefined, New[], undefined> {
  const { tier } = o
  const d = dice(o.seed ^ 0x6a2d)
  const f = floorOf(tier)
  const add: New[] = []
  const all: Placed[] = [...o.items]
  let left = o.budget
  const { room } = roomOutside('out', all, tier)
  const count = () => roomOutside('out', all, tier).used
  /** No more than this share of what fits out there. */
  const most = room * 0.35
  const price = (id: string) => ITEM[id].price
  const choose = (uses: string[], cap: number): string | null => {
    for (const use of uses) for (const style of o.taste) { const id = inStyle(use, style); if (id && price(id) <= Math.min(cap, left)) return id }
    // Outside, wood and stone go with everything.
    for (const use of uses) for (const style of ['nordic', 'rustic', 'minimal']) { const id = inStyle(use, style); if (id && price(id) <= Math.min(cap, left)) return id }
    return null
  }
  const trees = treesOf(all, tier, o.signs)
  const boxes: { x: number; y: number; w: number; h: number }[] = all.filter((p) => placeOf(p.item) === 'out').map((p) => ({ x: p.x, y: p.y, ...sizeOf(p) }))
  const put = (list: New[], loose = false): boolean => {
    const cost = list.reduce((n, p) => n + price(p.item), 0)
    if (cost > left || count() + list.length > Math.max(most, 0)) return false
    const n = all.length
    for (const p of list) {
      if (cantPlace(p, all, tier)) { all.length = n; return false }
      all.push({ ...p, id: `garden-${all.length}` })
    }
    if (!loose && !findWay(all.slice(n), all.slice(0, n), tier)) { all.length = n; return false }
    left -= cost
    add.push(...list)
    return true
  }
  const make = (item: string, x: number, y: number, turn = 0): New => ({ item, x, y, turn, tint: 0 })

  // Beside the house, the same on both sides
  const lantern = choose(['gardenlantern', 'streetlamp'], left / 8)
  const box = choose(['flowerbox'], left / 8)
  const lights = all.some((p) => ['gardenlantern', 'streetlamp'].includes(familyOf(p.item)) && p.y > 20)
  if (lantern && box && !lights) for (const side of [0, 1]) {
    yield
    const x = side ? f.x + f.w + 1 : f.x - 2
    put([make(lantern, x, FRONT - 1), make(box, side ? x + 1 : x - 2, FRONT - 1)])
  }

  // A bench with a view of the pond
  if (!boxes.some((b) => Math.abs(b.x - POND.x / 16) < 5 && Math.abs(b.y - POND.y / 16) < 5)) {
    yield
    const [px, py] = [Math.round(POND.x / 16), Math.round(POND.y / 16)]
    const bench = choose(['gardenbench'], left / 6)
    const birds = choose(['birdbath', 'birdhouse', 'gnome'], left / 6)
    const list = [...(bench ? [make(bench, px - 1, py - 4, 0)] : []), ...(lantern ? [make(lantern, px + 2, py - 4)] : []), ...(birds ? [make(birds, px - 3, py - 4)] : [])]
    if (list.length > 1 && put(list)) boxes.push({ x: px - 3, y: py - 4, w: 6, h: 1 })
  }

  // The large ones, with lawn around them
  const beds = BEDS.map((b) => ({ b, k: d.next() - (b.id === 'corner' ? -2 : 0) })).sort((a, b) => a.k - b.k).map((x) => x.b)
  const big = Math.max(1, tier + 1)
  let done = 0
  for (const bed of beds) {
    if (done >= big || count() + bed.parts.length > most) break
    const list: { item: string; x: number; y: number; turn: number }[] = []
    let cost = 0
    let ok = true
    for (const q of [...bed.parts].sort((a, b) => +!!b.must - +!!a.must)) {
      const same = list.find((p) => q.uses.includes(familyOf(p.item)))
      const item: string | null = same && price(same.item) <= left / 2 - cost ? same.item : choose(q.uses, left / 2 - cost)
      if (!item) { if (q.must) { ok = false; break } continue }
      cost += price(item)
      list.push({ item, x: q.x, y: q.y, turn: q.turn ?? 0 })
    }
    if (!ok || list.length < 2) continue
    const spots: [number, number, number][] = []
    for (let y = 0; y + bed.h <= FRONT; y++) for (let x = 0; x + bed.w <= 60; x++) {
      if (x < f.x + f.w + 2 && x + bed.w > f.x - 2 && y + bed.h > f.y - 4) continue
      if (boxes.some((b) => x < b.x + b.w + 3 && b.x < x + bed.w + 3 && y < b.y + b.h + 3 && b.y < y + bed.h + 3)) continue
      if (x < PICNIC.x + 5 && x + bed.w > PICNIC.x - 2 && y < PICNIC.y + 4 && y + bed.h > PICNIC.y - 2) continue
      const felled = trees.filter(([a, b]) => a >= x - 1 && a <= x + bed.w && b >= y - 1 && b <= y + bed.h + 1).length
      // Near the house, but not all on one side
      spots.push([Math.abs(x + bed.w / 2 - 30) * 0.25 + Math.abs(y + bed.h / 2 - f.y - f.h / 2) * 0.3 + felled * 2 + d.next() * 6, x, y])
    }
    spots.sort((a, b) => a[0] - b[0])
    for (const [, x, y] of spots.slice(0, 12)) {
      yield
      if (!put(list.map((p) => make(p.item, x + p.x, y + p.y, p.turn)))) continue
      boxes.push({ x, y, w: bed.w, h: bed.h })
      done++
      stones(x + (bed.w >> 1), y + bed.h)
      break
    }
  }

  /** From a cluster to the row in front of the house, with a gap after each. */
  function stones(x: number, y: number): void {
    const id = choose(['steppingstones'], left / 20)
    if (!id) return
    const right = x >= 30
    const to = right ? Math.max(x, f.x + f.w + 4) : Math.min(x, f.x - 5)
    const step = (sx: number, sy: number, turn: number) => { if (left >= price(id) * 2 && count() < most) put([make(id, sx, sy, turn)], true) }
    for (let i = x; right ? i < to : i > to; i += right ? 3 : -3) step(i, y, 0)
    for (let j = y + 1; j < FRONT - 2; j += 3) step(to, j, 1)
  }
  return add
}
