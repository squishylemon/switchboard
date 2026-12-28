// The shop's page for pets: who lives here, what they're called and wear, and who could move in.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { MANAGER, SELL, YOU, type OfficeState } from '../../../shared/office'
import { hasNeck, HEARTS, heartsOf, PATS_A_HEART, PET_NAME, PET_ROOM, PETS, petsOf, STUDIO_CAT, WEAR, type Pet, type PetKind, type PetSlot } from '../../../shared/pets'
import { api } from '../api'
import { drawPet, PET_COATS, petSize, type PetLook, type PetPose } from '../office/petArt'
import { paint } from '../room/art'
import { arrows, LatePic, short, Strip } from './catalogUi'
import { oops } from './OfficePeople'
import { Price } from './OfficeShops'
import { useOffice } from './officePanels'
import { Btn, Ico, Sure } from './OfficeUi'

const KINDS = Object.keys(PETS) as PetKind[]
/** With some room above it for a hat. */
function petPic(look: PetLook): HTMLCanvasElement {
  const { w, h } = petSize(look.kind, 'sit')
  return paint(w + 4, h + 6, (_, g) => drawPet(g, (w + 4) >> 1, h + 4, look, 'sit', 'right', 0))
}
const petKey = (l: PetLook): string => `pet ${l.kind} ${l.coat} ${l.neck} ${l.head} ${l.back}`
const PetPic = ({ look, box = [88, 72] }: { look: PetLook; box?: [number, number] }) => <LatePic id={petKey(look)} make={() => petPic(look)} box={box} />

/** It sits, walks and does its own thing in turn. */
function PetView({ look }: { look: PetLook }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const still = useOffice().sim?.still ?? false
  const key = petKey(look)
  useEffect(() => {
    const g = ref.current!.getContext('2d')!
    const poses: PetPose[] = ['sit', 'walk', 'own', 'sleep']
    let frame = 0
    const from = performance.now()
    let last = -1e9
    const loop = (now: number) => {
      if (!still) frame = requestAnimationFrame(loop)
      if (now - last < 60) return
      last = now
      const t = still ? 0 : Math.max(0, now - from) / 1000
      const pose = poses[Math.floor(t / 3) % poses.length]
      g.fillStyle = '#7fb45a'
      g.fillRect(0, 0, 80, 48)
      g.fillStyle = '#7bb057'
      for (let i = 0; i < 80; i += 16) for (let j = 0; j < 48; j += 16) if ((i + j) % 32) g.fillRect(i, j, 16, 16)
      // The cat hangs over the edge of something warm when it kneads.
      const y = look.kind === 'cat' && pose === 'own' ? 34 : 40
      drawPet(g, 40, y, look, pose, 'right', t)
    }
    loop(from)
    return () => cancelAnimationFrame(frame)
  }, [key, still])
  const k = Math.max(1, Math.floor(2 * (window.devicePixelRatio || 1))) / (window.devicePixelRatio || 1)
  return <canvas ref={ref} width={80} height={48} className="o-pic c-petview" style={{ width: 80 * k, height: 48 * k }} aria-hidden />
}

const Coats = ({ kind, coat, onPick }: { kind: PetKind; coat: number; onPick: (n: number) => void }) => {
  const all = PET_COATS[kind]
  const now = all[coat] ? coat : 0
  return (
    <div className="c-field"><span>Coat: {all[now].name}</span>
      <Strip label="Coat" value={String(now)} onPick={(n) => onPick(Number(n))} all={all.map((c, i) => ({ id: String(i), name: c.name, pic: <PetPic look={{ kind, coat: i }} box={[50, 38]} /> }))} />
    </div>
  )
}

const SLOTS: [PetSlot, string][] = [['neck', 'Neck'], ['head', 'Head'], ['back', 'Back']]

function PetCard({ pet, state }: { pet: Pet; state: OfficeState }) {
  const [name, setName] = useState(pet.name)
  const [wear, setWear] = useState<Partial<Record<PetSlot, string | null>>>({})
  const known = PETS[pet.kind]
  const worn = (s: PetSlot) => (wear[s] !== undefined ? wear[s] : pet[s]) ?? null
  const look = { kind: pet.kind, coat: pet.coat, neck: worn('neck') ?? undefined, head: worn('head') ?? undefined, back: worn('back') ?? undefined } as PetLook
  const fresh = WEAR.filter((w) => worn(w.slot) === w.id && !pet.own.includes(w.id))
  const cost = fresh.reduce((n, w) => n + w.price, 0)
  const change = (patch: Parameters<typeof api.office.pet>[2]) => api.office.pet(state.id, pet.id, patch).catch(oops)
  const rename = () => { const n = name.trim(); if (n && n !== pet.name) void change({ name: n }); else setName(pet.name) }
  const put = (slot: PetSlot, id: string | null) => {
    if (id && !pet.own.includes(id)) setWear({ ...wear, [slot]: id })
    // What's in its basket already is simply put on.
    else { setWear({ ...wear, [slot]: undefined }); void change({ [slot]: id }) }
  }
  const nameOf = (id: string) => (id === YOU ? 'You' : id === MANAGER ? 'Claude' : state.workers.find((w) => w.id === id)?.name)
  const friends = Object.keys(pet.bonds).filter((id) => pet.bonds[id].n > 0 && nameOf(id)).sort((a, b) => pet.bonds[b].n - pet.bonds[a].n).slice(0, 4)
  return (
    <section className="c-pet">
      <div className="c-show">
        <PetView look={look} />
        <label className="c-field">
          <span>Name</span>
          <input className="o-field" spellCheck={false} maxLength={PET_NAME} value={name} placeholder={pet.id === STUDIO_CAT ? 'The studio’s cat' : known.name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
          <small className="o-dim">{known.note}</small>
        </label>
      </div>
      <Coats kind={pet.kind} coat={pet.coat} onPick={(coat) => void change({ coat })} />
      {SLOTS.filter(([s]) => s !== 'neck' || hasNeck(pet.kind)).map(([slot, label]) => (
        <div className="c-field" key={slot}><span>{label}</span>
          <div className="c-chips" role="group" aria-label={label}>
            <button className="c-chip" aria-pressed={!worn(slot)} onClick={() => put(slot, null)}>Nothing</button>
            {WEAR.filter((w) => w.slot === slot).map((w) => <button key={w.id} className="c-chip" aria-pressed={worn(slot) === w.id} onClick={() => put(slot, w.id)}>{w.name}{!pet.own.includes(w.id) && <small>{short(w.price)}</small>}</button>)}
          </div>
        </div>
      ))}
      {cost > 0 && (
        <div className="o-row">
          <Btn look="go" icon="coin" disabled={cost > state.funds} onClick={() => void change(Object.fromEntries(fresh.map((w) => [w.slot, w.id]))).then(() => setWear({}))}>Buy for {short(cost)}</Btn>
          <Btn onClick={() => setWear({})}>Put back</Btn>
          <span className={cost > state.funds ? 'o-bad' : 'o-dim'} role="status">{cost > state.funds ? `${short(cost - state.funds)} more than there is in the safe.` : 'It’s only trying it on.'}</span>
        </div>
      )}
      <div className="c-field"><span>Friends</span>
        {friends.length ? friends.map((id) => {
          const n = heartsOf(pet, id)
          return <div key={id} className="c-friend"><b>{nameOf(id)}</b><span role="img" aria-label={`${n} of ${HEARTS} hearts`}>{Array.from({ length: HEARTS }, (_, i) => <Ico key={i} name={i < n ? 'heart' : 'noheart'} />)}</span></div>
        }) : <small className="o-dim">Pat it in the office. {PATS_A_HEART} pats make a heart, one an hour counts, and hearts never go away.</small>}
      </div>
      {pet.id !== STUDIO_CAT && (
        <div className="o-row">
          <Btn title="It’s fine there, and can come back for free" onClick={() => void change({ away: true })}>Move to a colleague’s home</Btn>
          {pet.kind === 'robot' && <Sure ask={`Sell ${pet.name} for ${short(known.fee * SELL)}?`} yes="Sell it" onYes={() => api.office.sellPet(state.id, pet.id).catch(oops)}>{(ask) => <Btn icon="coin" onClick={ask}>Sell for {short(known.fee * SELL)}</Btn>}</Sure>}
        </div>
      )}
    </section>
  )
}

function Adopt({ kind, state, full, onDone }: { kind: PetKind; state: OfficeState; full: string | null; onDone: (id: string) => void }) {
  const { fee, names, name: what, note } = PETS[kind]
  const taken = petsOf(state).map((p) => p.name)
  const free = names.filter((n) => !taken.includes(n))
  const all = free.length ? free : names
  const [n, setN] = useState(() => Math.floor(Math.random() * all.length))
  const [name, setName] = useState(all[n % all.length])
  const [coat, setCoat] = useState(0)
  const [busy, setBusy] = useState(false)
  const poor = fee > state.funds
  const adopt = async () => {
    setBusy(true)
    try { onDone((await api.office.adopt(state.id, { kind, coat, name: name.trim() })).id) } catch (e) { oops(e); setBusy(false) }
  }
  return (
    <section className="c-pet">
      <div className="c-show">
        <PetView look={{ kind, coat }} />
        <div className="c-field">
          <label htmlFor="pet-name">Name</label>
          <div className="c-dice">
            <input id="pet-name" className="o-field" spellCheck={false} maxLength={PET_NAME} value={name} onChange={(e) => setName(e.target.value)} />
            <Btn icon="dice" aria-label="Another name" title="Another name" onClick={() => { const next = (n + 1) % all.length; setN(next); setName(all[next]) }} />
          </div>
        </div>
      </div>
      <p className="o-dim">{note} You can change its name and coat at any time.</p>
      <Coats kind={kind} coat={coat} onPick={setCoat} />
      <div className="o-row">
        <Btn look="go" icon="coin" disabled={poor || !!full || busy || !name.trim()} onClick={() => void adopt()}>{kind === 'robot' ? 'Buy' : 'Adopt'} for {short(fee)}</Btn>
        <span className={poor || full ? 'o-bad' : 'o-dim'} role="status">{full ?? (poor ? `${short(fee - state.funds)} more than there is in the safe.` : !name.trim() ? 'It needs a name.' : `A ${what.toLowerCase()} costs nothing after that.`)}</span>
      </div>
    </section>
  )
}

export function PetsTab({ state }: { state: OfficeState }) {
  const pets = petsOf(state)
  const home = pets.filter((p) => !p.away && Object.hasOwn(PETS, p.kind))
  const away = pets.filter((p) => p.away && Object.hasOwn(PETS, p.kind))
  const [open, setOpen] = useState<string | null>(null)
  const room = PET_ROOM[state.tier]
  const full = home.length >= room ? `There’s room for ${room} pets here${state.tier < PET_ROOM.length - 1 ? ', and for more in a bigger building' : ''}.` : null
  const pet = home.find((p) => p.id === open)
  const kind = KINDS.find((k) => k === open)
  const card = (id: string, look: PetLook, name: string, below: ReactNode) => (
    <button key={id} role="radio" aria-checked={open === id} tabIndex={open === id || (!open && id === home[0].id) || (!KINDS.includes(id as PetKind) ? false : open === null && id === KINDS[0]) ? 0 : -1} onClick={() => setOpen(open === id ? null : id)}>
      <PetPic look={look} /><b>{name}</b>{below}
    </button>
  )
  return (
    <>
      <section>
        <h3 className="o-text">Living here</h3>
        <p className="o-dim">{home.length} of {room} pets. They need nothing and are always fine.</p>
        <div className="c-shapes" role="radiogroup" aria-label="Living here" onKeyDown={arrows}>
          {home.map((p) => card(p.id, p, p.name || 'The studio’s cat', <span className="o-dim">{p.name ? PETS[p.kind].name : ' '}</span>))}
        </div>
      </section>
      {pet && <PetCard key={pet.id} pet={pet} state={state} />}
      {away.length > 0 && (
        <section>
          <h3 className="o-text">At a colleague’s home</h3>
          {away.map((p) => <div className="c-friend" key={p.id}><PetPic look={p} box={[44, 36]} /><b>{p.name}</b><Btn disabled={!!full} title={full ?? undefined} onClick={() => api.office.pet(state.id, p.id, { away: false }).catch(oops)}>Bring back</Btn></div>)}
        </section>
      )}
      <section>
        <h3 className="o-text">Looking for a home</h3>
        <div className="c-shapes" role="radiogroup" aria-label="Looking for a home" onKeyDown={arrows}>
          {KINDS.map((k, i) => card(k, { kind: k, coat: (i + 1) % PET_COATS[k].length }, PETS[k].name, <Price n={PETS[k].fee} funds={state.funds} />))}
        </div>
      </section>
      {kind && <Adopt key={kind} kind={kind} state={state} full={full} onDone={setOpen} />}
    </>
  )
}
