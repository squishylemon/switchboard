// What's coming in the next version: what the project says it has built and nobody can get yet, from its
// changelog's unreleased part and the files that came since the last version. Plain reading, no Claude.
import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { git, isSecret } from '../officeRepo'
import { versionOf } from './changes'
import { hasSecret, privatePath } from './text'
import { alike } from './unasked'

export interface Point { about: string; text: string }
export interface Ahead {
  /** What the changelog calls it, or null for "Unreleased". */
  version: string | null
  points: Point[]
  /** When the changelog last changed. */
  at: number
}

const LOG = /^(?:changelog|changes|history|release[-_ ]?notes)(?:\.(?:md|markdown|txt))?$/i
const NOT_OUT = /\b(?:unreleased|upcoming|next (?:version|release)|in development)\b/i
const MOST = 1_000_000

/** Something about a weakness helps those who'd use it, as long as people don't have the fix. */
const WEAK = /\b(?:secur\w*|insecur\w*|vulnerab\w*|exploit\w*|cve|xss|csrf|ssrf|rce|inject(?:ion|ed)\w*|travers(?:al|e)|privileges?|escalat\w*|leak(?:s|ed|ing)? \w*|attackers?|hijack\w*|spoof\w*|malicious|malware|phishing|unsafe|sanitiz\w*|harden\w*|encrypt\w*|decrypt\w*|sandbox\w*|passwords?|credentials?|api keys?|(?:access|auth|refresh|bearer|api|session) tokens?|sicherheits\w*|schwachstelle\w*)\b/i
/** Neither for people outside nor safe to tell. */
export const keptBack = (text: string): boolean => WEAK.test(text) || privatePath(text) || hasSecret(text, [])

const numbers = (v: string) => v.split('.').map(Number)
/** Whether a version comes after another one. */
function later(a: string, b: string): boolean {
  const [x, y] = [numbers(a), numbers(b)]
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}

/** The part at the top of a changelog that isn't in any of the versions that are out. */
export function unreleasedIn(log: string, tags: string[]): Omit<Ahead, 'at'> | null {
  const out = tags.map(versionOf)
  const points: Point[] = []
  let version: string | null = null
  let inside = false
  let level = 0
  let about = ''
  let fenced = false
  for (const line of log.replace(/<!--[\s\S]*?(?:-->|$)/g, '').split(/\r?\n/)) {
    if (/^\s*(?:```|~~~)/.test(line)) fenced = !fenced
    if (fenced) continue
    const head = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line)
    if (head) {
      const [, signs, words] = head
      const [found] = /\d+(?:\.\d+)+/.exec(words) ?? []
      // A heading of a version, not one about something in it.
      if (inside ? signs.length <= level : NOT_OUT.test(words) || (found && /^\W*(?:v(?:ersion)?|release)?\W*\d/i.test(words))) {
        const v = found ? versionOf(found) : null
        // Without a version that's out, a number alone doesn't say that it isn't.
        if (!(NOT_OUT.test(words) && !(v && out.includes(v))) && !(v && out.length && out.every((o) => later(v, o)))) break
        inside = true
        level = signs.length
        version ??= found ?? null
        about = ''
      } else if (inside) about = words
      continue
    }
    if (!inside) continue
    const point = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line)
    const last = points.at(-1)
    if (point && (point[1].length < 2 || !last)) points.push({ about, text: point[2] })
    // A line that goes on, or a point below another one.
    else if (line.trim() && last && /^\s/.test(line)) last.text += ` ${line.trim().replace(/^[-*+]\s+/, '')}`
    else if (line.trim()) points.push({ about, text: line.trim() })
  }
  const told = points.filter((p) => !keptBack(`${p.about}\n${p.text}`))
  return told.length ? { version, points: told } : null
}

/** What's coming, as the first of the project's folders that has a changelog says it. */
export async function aheadOf(folders: string[], tags: Record<string, string[]>): Promise<Ahead | null> {
  for (const f of folders) {
    const name = (await readdir(f).catch(() => [])).find((n) => LOG.test(n))
    if (!name) continue
    const path = join(f, name)
    const st = await stat(path).catch(() => null)
    if (!st?.isFile() || st.size > MOST) continue
    const found = unreleasedIn(await readFile(path, 'utf8').catch(() => ''), tags[f] ?? [])
    if (found) return { ...found, at: st.mtimeMs }
  }
  return null
}

const PICTURE = /\.(?:png|jpe?g|webp|gif)$/i
/** Files that came since the last version, also those without a commit. Only their names: what's in them nobody has said. */
export async function newFiles(folders: string[], tags: Record<string, string[]>): Promise<{ files: string[]; pictures: string[] }> {
  const all: string[] = []
  for (const f of folders) {
    const [tag] = [...(tags[f] ?? [])].sort((a, b) => (later(versionOf(a), versionOf(b)) ? -1 : 1))
    const since = tag ? await git(f, folders, ['diff', '--name-only', '--diff-filter=A', '--relative', `refs/tags/${tag}`, '--', '.']) : null
    const loose = await git(f, folders, ['ls-files', '--others', '--exclude-standard', '--', '.'])
    all.push(...`${since ?? ''}\n${loose ?? ''}`.split('\n').map((n) => n.trim()).filter(Boolean))
  }
  const names = [...new Set(all)].filter((n) => !isSecret(n) && !keptBack(n.replace(/[-_./]+/g, ' ')))
  return { files: names.filter((n) => !PICTURE.test(n)).slice(0, 20), pictures: names.filter((n) => PICTURE.test(n)).slice(0, 15) }
}

/* ---------- One part after the other ---------- */

const AT_ONCE = 6
const same = (a: string, b: string) => a === b || alike(a, b)

/** What the next part is about: things nobody has told yet, those that belong together first. */
export function nextPart(points: Point[], told: string[]): Point[] {
  const fresh = points.filter((p) => !told.some((t) => same(t, p.text)))
  return fresh.filter((p) => p.about === fresh[0].about).slice(0, AT_ONCE)
}

/* ---------- What a post about it may say ---------- */

const NOT_YET = /\b(?:(?:not|n['’]t) (?:been )?(?:out|released|available|finished|ready)|not yet|(?:out|released|available) yet|unreleased|upcoming|in development|in the works|next (?:version|update|release)|coming (?:up|in|with|to)|noch nicht|nächste\w* (?:version|update)|in (?:arbeit|entwicklung)|prochaine (?:version|mise)|pas encore|próxim[ao]|todavía no|aún no|ainda não|prossim[ao]|non ancora)\b/i
const MONTH = '(?:jan(?:uary|uar)?|feb(?:ruary|ruar)?|mar(?:ch)?|märz|apr(?:il)?|may|mai|june?|juni|july?|juli|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|oktober|nov(?:ember)?|dec(?:ember)?|dezember)'
const DATE = new RegExp([
  String.raw`\b20\d\d-\d\d?(?:-\d\d?)?\b`, String.raw`\b\d{1,2}\/\d{1,2}\/(?:20)?\d\d\b|\b\d{1,2}\. ?\d{1,2}\. ?20\d\d\b`, String.raw`\bQ[1-4]\b`, String.raw`\b(?:in|by|during|early|late|mid|im jahr) 20\d\d\b`,
  String.raw`\b${MONTH}\.? \d{1,2}(?:st|nd|rd|th)?\b`, String.raw`\b\d{1,2}(?:st|nd|rd|th|\.)? (?:of )?${MONTH}\b`, String.raw`\b(?:in|by|this|next|early|late|mid|until|before) (?:january|february|march|april|may|june|july|august|september|october|november|december)\b`,
  String.raw`\b(?:tomorrow|tonight|(?:in|within) (?:the )?(?:next )?[\w-]+ (?:days?|weeks?|months?|years?)|(?:this|next|by) (?:week|weekend|month|year|spring|summer|autumn|fall|winter|christmas|easter)|(?:on|by|this|next) (?:mon|tues|wednes|thurs|fri|satur|sun)day)\b`,
  String.raw`\b(?:morgen|nächste[nrs]? (?:woche|monat|jahr)|in \w+ (?:tagen|wochen|monaten))\b`
].join('|'), 'i')

/** Why a post about what's coming can't stay as it is, for whoever wrote it. Null when it can. */
export function wrongAhead(text: string): string | null {
  if (!NOT_YET.test(text)) return 'This is about something nobody can get yet, and the text doesn’t say so. Say it clearly in every version of the text, for example “This isn’t out yet.”'
  const [date] = DATE.exec(text) ?? []
  if (date) return `The text says when: “${date}”. Nobody has promised a date for this, so name none, not even roughly.`
  const [weak] = WEAK.exec(text) ?? []
  if (weak) return `“${weak}” sounds like something about security. Nothing about that goes out before the version does. Leave it out.`
  return null
}
