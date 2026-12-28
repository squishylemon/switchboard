// The shop's page for the 25 styles: a little room in each of them, and the plaque for eight different things.
import { WARES } from '../../../shared/catalog/search'
import { STYLES } from '../../../shared/catalog/styles'
import { ITEM, type OfficeState } from '../../../shared/office'
import { SET, setsOf } from '../../../shared/plot'
import { api } from '../api'
import { paint } from '../room/art'
import { LatePic } from './catalogUi'
import { oops } from './OfficePeople'
import { Btn, Ico, paintItem } from './OfficeUi'

/** A room with things of one style: what hangs, what stands at the wall, a rug and something to sit on. */
function roomPic(style: string): HTMLCanvasElement {
  const pick = (aisle: string, fits: (w: number, h: number) => boolean, from = 0) => {
    const all = WARES.filter((w) => w.aisle === aisle && w.items.some((i) => i.id === `${w.id}.${style}`) && fits(w.items[0].w, w.items[0].h))
    return all.length ? ITEM[`${all[from % all.length].id}.${style}`] : null
  }
  return paint(150, 84, (px, g) => {
    px(0, 0, 150, 40, '#efe2c4')
    px(0, 0, 150, 2, '#dccba4')
    px(0, 38, 150, 3, '#8f5330')
    px(0, 41, 150, 43, '#c99a62')
    for (let y = 41; y < 84; y += 8) { px(0, y, 150, 1, '#b98a52'); px((y * 7) % 130, y, 1, 8, '#b98a52') }
    /** Its middle and its foot. */
    const put = (i: ReturnType<typeof pick>, x: number, foot: number) => {
      if (!i) return
      const c = paintItem(i, 0, 0)
      g.drawImage(c, Math.round(x - c.width / 2), Math.round(foot - c.height))
    }
    const rug = pick('floor', (w, h) => w >= 3 && h <= 3)
    if (rug) { const c = paintItem(rug, 0, 0); g.drawImage(c, 75 - (c.width >> 1), 66 - (c.height >> 1)) }
    put(pick('wall', (w) => w === 2), 58, 30)
    put(pick('wall', (w) => w === 1), 96, 28)
    put(pick('work', (w, h) => w === 2 && h === 1), 24, 52)
    put(pick('decor', (w, h) => w === 1 && h === 1), 124, 52)
    put(pick('comfort', (w) => w >= 2), 66, 72)
    put(pick('decor', (w, h) => w === 1 && h === 1, 1), 112, 76)
  })
}

const Pips = ({ n }: { n: number }) => <span className="c-pips" aria-hidden>{Array.from({ length: SET }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>

/** How far a style is, and the plaque when it's earned. */
export function SetLine({ state, style }: { state: OfficeState; style: string }) {
  const { name, note } = STYLES.find((s) => s.id === style)!
  const have = setsOf(state.items)[style]?.length ?? 0
  const done = state.plaques?.includes(style)
  return (
    <div className="c-set">
      <p className="o-dim">{note}</p>
      {done ? <p>You have the {name} plaque.</p> : (
        <div className="o-row">
          <Pips n={have} />
          <span>{Math.min(have, SET)} of {SET} different things for the {name} plaque</span>
          {have >= SET && <Btn look="go" onClick={() => api.office.plaque(state.id, style).catch(oops)}>Hang up the plaque</Btn>}
        </div>
      )}
    </div>
  )
}

export function SetsTab({ state, onStyle }: { state: OfficeState; onStyle: (id: string) => void }) {
  const sets = setsOf(state.items)
  return (
    <>
      <p className="o-dim">Eight different things in one style earn its plaque for the wall. It’s only for show, and never runs out.</p>
      <div className="c-sets">
        {STYLES.map((s) => {
          const n = Math.min(SET, sets[s.id]?.length ?? 0)
          const done = state.plaques?.includes(s.id)
          return (
            <button key={s.id} title={s.note} aria-label={`${s.name}, ${done ? 'you have the plaque' : `${n} of ${SET} things for the plaque`}`} onClick={() => onStyle(s.id)}>
              <LatePic id={`room ${s.id}`} box={[150, 84]} make={() => roomPic(s.id)} />
              <b>{s.name}</b>
              {done ? <span className="c-done"><Ico name="check" /> Plaque</span> : n >= SET ? <span className="c-done">Plaque is ready</span> : <Pips n={n} />}
            </button>
          )
        })}
      </div>
    </>
  )
}
