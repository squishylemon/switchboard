/** Who says what to whom: conversations that fit two people, and what they remember about each other. */
import { bondKey, type Bond, type Job, type Trait, type Worker } from '../../../shared/office'
import { LEGENDS } from '../../../shared/legends'
import type { Dir } from '../room/art'
import { pick } from './chance'
import { FACTS, fill, gapsOf, TALKS, type Needs, type Stage, type Turn, type Values } from './lines'
import { together } from './play'
import type { Actor, OfficeSim, Script } from './sim'
import { spot, tileOf } from './world'

const HOUR = 3_600_000
const NONE: Bond = { points: 0, talks: 0, lastAt: 0, facts: [] }
const bondOf = (s: OfficeSim, a: string, b: string): Bond => s.state.bonds[bondKey(a, b)] ?? NONE

/** Friends from 24 points, rivals from -6. Before 4, they hardly know each other. */
export function stageOf(b: Bond): Stage {
  return b.points <= -6 ? 'rivals' : b.points >= 24 ? 'friends' : b.points >= 4 || b.talks > 3 ? 'colleagues' : 'strangers'
}
export const stageBetween = (s: OfficeSim, a: Actor, b: Actor): Stage => stageOf(bondOf(s, a.id, b.id))

/** Some pairs rub each other up the wrong way, always the same ones: about one in six, and more of tidy and messy people. */
function friction(a: Worker, b: Worker): boolean {
  const seed = [...bondKey(a.id, b.id)].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7) % 12
  const has = (w: Worker, t: Trait) => w.traits.includes(t)
  const clash = (x: Trait, y: Trait) => (has(a, x) && has(b, y)) || (has(a, y) && has(b, x))
  return seed < (clash('neat', 'messy') || clash('quiet', 'joker') ? 5 : 2)
}

/** Reading time for a bubble. */
export const readFor = (text: string): number => Math.max(1.7, Math.min(4.2, 1 + text.length * 0.06))

const lastJob = (s: OfficeSim, id: string): Job | undefined => s.state.jobs.findLast((j) => j.worker === id && j.status !== 'running')

/** A file both of them changed within a day, by its name. */
function sharedFile(s: OfficeSim, a: string, b: string): string | undefined {
  const since = Date.now() - 24 * HOUR
  const mine = new Set<string>()
  for (const j of s.state.jobs) if (j.worker === a && (j.endedAt ?? j.startedAt) > since) for (const f of j.files) mine.add(f.path)
  for (const j of s.state.jobs) if (j.worker === b && (j.endedAt ?? j.startedAt) > since) for (const f of j.files) if (mine.has(f.path)) return f.path.split(/[\\/]/).pop()
  return undefined
}

interface Plan { id: string; turns: Turn[]; values: Values; points: number; fact?: { id: string; teller: string }; used?: string }

const REPLY = ['Ha!', 'Really?', 'Same here', 'Tell me more!', 'No way!', 'True', 'Good point', 'I know, right?']

/** Something for `a` to start with `m`. Two people who work here remember it. */
function choose(s: OfficeSim, a: Actor, m: Actor): Plan | null {
  const [wa, wm] = [s.workerOf(a.id), s.workerOf(m.id)]
  const both = !!wa && !!wm
  const bond = bondOf(s, a.id, m.id)
  const stage = both ? stageOf(bond) : null
  const now = Date.now()
  const file = both ? sharedFile(s, a.id, m.id) : undefined
  const morning = new Date(now).getHours() < 12
  const recentJob = (id: string) => { const j = lastJob(s, id); return j && now - (j.endedAt ?? 0) < HOUR ? j : undefined }
  /** Whether it fits with `p0` as speaker 0. */
  const fits = (n: Needs | undefined, p0: Actor, p1: Actor): boolean => {
    if (!n) return true
    const [t0, t1] = [s.workerOf(p0.id)?.traits ?? [], s.workerOf(p1.id)?.traits ?? []]
    if (n.first && !n.first.some((t) => t0.includes(t))) return false
    if (n.second && !n.second.some((t) => t1.includes(t))) return false
    if (n.stage && !(stage && n.stage.includes(stage))) return false
    if (n.morning && !morning) return false
    if (n.work === 'shared') return !!file
    return !n.work || recentJob(p0.id)?.status === n.work
  }
  const all: [number, Plan][] = []
  const points = both && friction(wa, wm) ? -2 : 3
  for (const t of TALKS) {
    if (s.heard.includes(t.id)) continue
    const [p0, p1] = t.turns[0][0] === 0 ? [a, m] : [m, a]
    if (!fits(t.needs, p0, p1)) continue
    const values: Values = { name: p0.name, other: p1.name, job: recentJob(p0.id)?.title, file }
    if (t.turns.some(([, text]) => gapsOf(text).some((g) => !values[g as keyof Values]))) continue
    const n = t.needs
    const weight = !n ? 0.7 : n.work ? 4 : n.stage ? 3 : 1.6
    // Turns are told from a's side from here on.
    const turns = p0 === a ? t.turns : t.turns.map(([who, text]): Turn => [who ? 0 : 1, text])
    all.push([weight, { id: t.id, turns, values, points: t.id === 'rival-truce' ? 4 : t.topic === 'work' && points > 0 ? 4 : points }])
  }
  if (both) {
    // The other one tells something, or gets asked about what they told.
    for (const f of FACTS) {
      const known = bond.facts.find((k) => k.id === f.id && k.teller === m.id)
      const values = { name: a.name, other: m.name }
      if (known) {
        const due = f.later === 'plan' ? !known.used && now - known.at > 20 * HOUR : now - Math.max(known.at + HOUR, (known.used ?? 0) + 8 * HOUR) > 0
        if (due) all.push([5, { id: `${f.id}+`, turns: f.followUp, values, points: points + 2, used: f.id }])
      } else if (stage !== 'rivals' && fits(f.needs, a, m) && !saidOther(s, m.id, f.group, f.id)) all.push([stage === 'strangers' ? 0.25 : 0.6, { id: f.id, turns: f.tell, values, points: points + 1, fact: { id: f.id, teller: m.id } }])
    }
  }
  const legend = wa?.legend && LEGENDS.find((l) => l.id === wa.legend)
  if (legend && !s.heard.includes('legend')) all.push([6, { id: 'legend', turns: [[0, pick(legend.lines)], [1, pick(REPLY)]], values: {}, points }])
  if (!all.length) return null
  let r = Math.random() * all.reduce((n, x) => n + x[0], 0)
  return (all.find((x) => (r -= x[0]) <= 0) ?? all[0])[1]
}

/** They told somebody something else of this kind: one favourite game, one plan at a time. */
function saidOther(s: OfficeSim, id: string, group: string, fact: string): boolean {
  for (const b of Object.values(s.state.bonds)) for (const f of b.facts) if (f.teller === id && f.id !== fact && FACTS.find((x) => x.id === f.id)?.group === group && !(group === 'plan' && f.used)) return true
  return false
}

const FLIP: Record<Dir, Dir> = { left: 'right', right: 'left', up: 'down', down: 'up' }

/** Take turns with somebody, face to face, with time to read each line. */
export function* converse(s: OfficeSim, a: Actor, m: Actor, turns: Turn[], values: Values, up = 'Chatting'): Script<boolean> {
  // Somebody at a desk gets up and stands next to the chair.
  const here = (m.sitting && s.next(m.stand ?? m, m)) || tileOf(m.stand ?? m)
  const at = s.next(spot(here.x, here.y), a)
  if (!at) return false
  const lines = turns.map(([who, text]) => ({ who: who ? m : a, text: fill(text, values), from: 0, secs: 0 }))
  let end = 0.3
  for (const l of lines) { l.from = end; l.secs = readFor(l.text); end += l.secs + 0.25 }
  let k = -1
  return yield* together(s, a, m, at, { ...here, dir: FLIP[at.dir] }, up, end, (t) => {
    if (k + 1 < lines.length && t >= lines[k + 1].from) {
      const l = lines[++k]
      s.say(l.who, l.text, l.secs)
      if (Math.random() < 0.3) (l.who === a ? m : a).face = 'happy'
    }
    if (k < 0) return
    const l = lines[k]
    l.who.arms = t - l.from < l.secs && Math.floor(t * 2.6) % 3 === 0 ? 'one' : 'down'
    ;(l.who === a ? m : a).arms = 'down'
  })
}

export function* chat(s: OfficeSim, a: Actor, m: Actor): Script<boolean> {
  const plan = choose(s, a, m)
  if (!plan) return false
  s.heard.push(plan.id)
  if (s.heard.length > 14) s.heard.shift()
  const ok = yield* converse(s, a, m, plan.turns, plan.values)
  if (!ok) return false
  for (const x of [a, m]) if (x.kind === 'worker') s.host.did(x.id, { chat: 32 })
  remember(s, a, m, plan.points, plan.fact, plan.used)
  return true
}

/** What just happened between two people who work here counts for how they get on. */
export function remember(s: OfficeSim, a: Actor, m: Actor, points: number, fact?: { id: string; teller: string }, used?: string): void {
  if (a.kind === 'worker' && m.kind === 'worker') s.host.talked(a.id, m.id, { points, fact, used })
}
