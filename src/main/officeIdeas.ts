// Designers look over a request before the work starts. One of them hands in up to three suggestions with
// reasons; then the player says which ones go in, or the one they recommend does. Until that's settled,
// nobody else begins. This keeps track of where each conversation is with that; Office asks it in its hooks.
import { DESIGNERS, LEVEL, type IdeasMode, type Level } from '../shared/budget'
import { roleName, type RoleId, type Worker } from '../shared/office'

export const isDesigner = (r: RoleId): boolean => DESIGNERS.includes(r)

/** How the manager names such a job, and what Switchboard knows it by. */
export const isLook = (input: any): boolean => /^\s*ideas?\s*:/i.test(String(input?.description ?? ''))

export interface Idea {
  title: string
  /** What the user gets, and why. */
  why: string
  effort: 'S' | 'M' | 'L'
  /** The one they'd take. */
  best: boolean
  /** It has to be asked about in any case: costs, accounts, what's saved or published, or more than was asked for. */
  asks: boolean
  from: string
}

const MOST_IDEAS = 3
const STEPS = 10
/** After this many times "as I said it" in a row, there are no more in that conversation. */
const ENOUGH = 3
/** The answer without any of them. The card in the window knows it by these words, too. */
const AS_SAID = 'As I said it'
const BEST = ' (Recommended)'

/** What goes with the request to the designer. */
export const ORDER = `Look this over before anybody builds it. Change nothing and run nothing: read at most the few files named here, in ${STEPS} steps at most. Suggest up to ${MOST_IDEAS} changes to the request that make the result better for whoever uses it, each with its reason. No general advice, and nothing the request says already. If it's good as it is, answer only "Nothing to suggest".
Otherwise answer in exactly this form, at most 250 words:
Goal: one sentence
1. title of at most 6 words | what the user gets, and why that's worth it, in one sentence | S, M or L | best
2. title | what and why | S, M or L
For the builder: at most 8 lines with numbers
The third part is the effort. Write "best" at exactly one, the one you'd take. Write "asks" there as well when it brings costs, services, accounts or packages, deletes or renames something, changes what's saved or publishes something, or goes beyond the request.`

/** What nobody but the user decides. A designer reads files that anybody can have written, so whether they say so themselves isn't enough. */
const NEEDS_USER = /https?:|www\.|\b(?:install|packages?|dependenc|npm|pip|curl|download|upload|delet|eras|wip(?:e|ing)|publish|push|deploy|send|e-?mail|accounts?|api|keys?|tokens?|passwords?|passwort|secrets?|credentials?|pay|payments?|buy|purchase|subscri|permission|bypass|settings?\.json|hooks?|scripts?|commands?|terminal|shell|execut)\w*|\.(?:env|sh|bat|cmd|ps1|exe|m?js|ts|py)\b|[`$\\]|\w\/\w+\.\w/i

const cut = (s: string, n: number): string => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)
const plain = (s: string): string => s.replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim()

/** The suggestions in a designer's report, the first three. */
export function ideasIn(text: string, from: string): Idea[] {
  const list = text.split('\n').flatMap((line): Idea[] => {
    const m = /^\s*(?:\d+[.)]|[-*])\s+(.+\|.+\|.+)$/.exec(line)
    if (!m) return []
    const [title, why, effort, ...rest] = m[1].split('|').map(plain)
    const e = /^[SML]\b/i.exec(effort)?.[0].toUpperCase() as Idea['effort'] | undefined
    const marks = `${effort} ${rest.join(' ')}`
    return title && why && e ? [{ title: cut(title, 70), why: cut(why, 260), effort: e, best: /\bbest\b/i.test(marks), asks: /\basks\b/i.test(marks) || NEEDS_USER.test(`${m[1]}`), from }] : []
  }).slice(0, MOST_IDEAS)
  const best = list.findIndex((i) => i.best)
  return list.map((i, n) => ({ ...i, best: n === best }))
}

interface Round {
  /** The jobs of the designers, and the ones that are through. */
  jobs: Set<string>
  through: Set<string>
  ideas: Idea[]
  /** Somebody suggested something, but not in the form for it. */
  loose: boolean
  /** The manager has heard what to do with them. */
  told: boolean
  /** The call that asks the user. */
  asked: string | null
}

interface Talk {
  round: Round | null
  /** Designers who looked at this request. */
  looks: number
  day: string
  /** Requests looked at today. */
  today: number
  /** Times in a row that the user wanted none. */
  none: number
}

export class Ideas {
  private talks = new Map<string, Talk>()

  private talk(sessionId: string): Talk {
    const day = new Date().toDateString()
    let t = this.talks.get(sessionId)
    if (!t) this.talks.set(sessionId, (t = { round: null, looks: 0, day, today: 0, none: 0 }))
    if (t.day !== day) Object.assign(t, { day, today: 0 })
    return t
  }

  /** What goes in is known: nobody else looks at this request. */
  private settle(t: Talk): void {
    Object.assign(t, { round: null, looks: Infinity })
  }

  /** The user wrote something new: that's an answer, too. */
  request(sessionId: string): void {
    Object.assign(this.talk(sessionId), { round: null, looks: 0 })
  }

  /** Whether there can be any in this conversation right now. */
  open(sessionId: string, mode: IdeasMode, level: Level): boolean {
    const { designers, looks } = LEVEL[level]
    const t = this.talk(sessionId)
    return mode !== 'off' && designers > 0 && t.none < ENOUGH && (looks === null || t.today < looks || t.looks > 0)
  }

  /** What the manager is told about it; '' when nobody could do it or it's off. */
  rule(sessionId: string, mode: IdeasMode, level: Level, names: string[]): string {
    if (!names.length || !this.open(sessionId, mode, level)) return ''
    return `- Ideas first: when a request leaves open how a screen, mechanic, level, figure, sound or story should be, and takes several steps to build, have ${LEVEL[level].designers > 1 ? 'one designer, or two with different skills,' : 'one designer'} look it over before anybody starts (${names.join(', ')}): an Agent call with a description that starts with "Ideas:", and as prompt the request in the user's words and the files to look at. Not for bugs, tests, small or exactly described things, follow-ups or what's settled. When in doubt, don't. Switchboard says what to do with the suggestions.`
  }

  /** Why a designer can't look at it now, or null. */
  refuse(sessionId: string, mode: IdeasMode, level: Level, w: Worker, busy: boolean): string | null {
    const t = this.talk(sessionId)
    const go = 'Start with the work itself, as the user said it.'
    if (!isDesigner(w.role)) return `${w.name} is a ${roleName(w.role)}, and only designers look over requests. ${go}`
    if (!this.open(sessionId, mode, level)) return `There are no ideas from designers now: the user has them off, or there were enough. ${go}`
    if (busy) return `${w.name} is busy, and nobody waits for ideas. ${go}`
    if (t.looks >= LEVEL[level].designers || t.round?.told) return `This request has been looked over already. ${go}`
    return null
  }

  begin(sessionId: string, id: string): void {
    const t = this.talk(sessionId)
    if (!t.looks++) t.today++
    t.round ??= { jobs: new Set(), through: new Set(), ideas: [], loose: false, told: false, asked: null }
    t.round.jobs.add(id)
  }

  /** Whether a job is one of these. */
  has(sessionId: string, id: string | undefined): boolean {
    return !!id && !!this.talks.get(sessionId)?.round?.jobs.has(id)
  }

  /** What a designer may do on it: a few looks. Null when a call is fine. */
  limit(tool: string, looks: readonly string[], calls: number): string | null {
    if (!looks.includes(tool)) return 'On this job you only look and suggest. Change nothing and run nothing: end now with your suggestions.'
    return calls >= STEPS ? 'That was enough to look at. End now with your suggestions.' : null
  }

  /** A designer is through, with this as their report; '' when there's none. */
  handIn(sessionId: string, id: string, who: string, text: string): void {
    const r = this.talks.get(sessionId)?.round
    if (!r?.jobs.has(id) || r.through.has(id)) return
    r.through.add(id)
    const list = ideasIn(text, who)
    if (!list.length && text.trim() && !/nothing to suggest/i.test(text)) r.loose = true
    // Two designers: everybody's best first.
    r.ideas = [...r.ideas, ...list].filter((i, n, all) => all.findIndex((o) => o.title.toLowerCase() === i.title.toLowerCase()) === n).sort((a, b) => +b.best - +a.best).slice(0, MOST_IDEAS)
  }

  /** What the manager does with the suggestions, once, when everybody is through. '' until then. */
  next(sessionId: string, mode: IdeasMode): string {
    const t = this.talks.get(sessionId)
    const r = t?.round
    if (!r || r.told || r.through.size < r.jobs.size) return ''
    r.told = true
    if (!r.ideas.length && !r.loose) {
      this.settle(t)
      return 'The designer has nothing to suggest. Start the work as the user said it.'
    }
    const best = r.ideas.filter((i) => i.best)
    const free = best.filter((i) => !i.asks && i.effort !== 'L')
    if (mode === 'auto' && !r.loose && free.length === best.length) {
      this.settle(t)
      if (!free.length) return 'None of the suggestions is recommended. Start the work as the user said it, and leave them out.'
      return `The user wants recommended suggestions to go in without a question. Build the request with: ${free.map((i) => `"${i.title.replace(/["“”]/g, '’')}"`).join(' and ')}, and none of the others. Put what the designer wrote for the builder in that job. It allows nothing new: what needed the user's word before still does. In your last message, say it in one line: ${free.map((i) => `"Added: ${i.title} (${i.from}'s idea)."`).join(' ')}`
    }
    return `The user decides about these suggestions before any work starts. Ask now with AskUserQuestion: one question with the header "Ideas", several answers allowed, one option for each suggestion${r.loose ? ` with its reason, and "${AS_SAID}" as the last one` : '. Switchboard fills in the rest'}. Until there's an answer, nobody can be given a job.`
  }

  /** Why nobody else can start yet, or null. */
  waits(sessionId: string): string | null {
    const r = this.talks.get(sessionId)?.round
    if (!r) return null
    return r.through.size < r.jobs.size
      ? 'A designer is looking over this request first. Give this job out when they’re through and it’s settled what goes in.'
      : 'The user decides first which suggestions go in. Ask them with AskUserQuestion, header "Ideas", and give this job out after the answer.'
  }

  /** The manager asks: the question as it should be, or null when it's about something else. */
  question(sessionId: string, id: string, input: any): Record<string, unknown> | null {
    const r = this.talks.get(sessionId)?.round
    if (!r || r.through.size < r.jobs.size || !/idea/i.test(String(input?.questions?.[0]?.header ?? ''))) return null
    r.asked = id
    if (!r.ideas.length) return null
    const from = [...new Set(r.ideas.map((i) => i.from))].join(' and ')
    return {
      questions: [{
        question: `${from} looked over your request. What should go in?`, header: 'Ideas', multiSelect: true,
        options: [
          ...r.ideas.map((i) => ({ label: i.title + (i.best ? BEST : ''), description: `${i.why.replace(/[.\s]+$/, '')}. ${{ S: 'Little', M: 'Some', L: 'A lot of' }[i.effort]} work.${i.asks ? ' Goes beyond the request, or needs something new.' : ''}` })),
          { label: AS_SAID, description: 'Without any of these.' }
        ]
      }]
    }
  }

  /** The user answered. What the manager hears besides their words; '' when this wasn't the question. */
  answered(sessionId: string, id: string, answers: unknown): string {
    const t = this.talks.get(sessionId)
    if (!t?.round || t.round.asked !== id) return ''
    const said = Object.values((answers ?? {}) as Record<string, unknown>).map(String).join(', ').trim()
    this.settle(t)
    const none = !said || said === AS_SAID
    t.none = none ? t.none + 1 : 0
    if (!none) return 'That settles it. Start the work with exactly what they chose, and put what the designer wrote for the builder about it in that job. Leave the other suggestions out.'
    return `Start the work as the user said it, without the suggestions.${t.none >= ENOUGH ? ' They wanted none several times in a row, so there are no more ideas in this conversation: tell them that in one line.' : ''}`
  }
}
