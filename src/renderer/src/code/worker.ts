/**
 * Colours code away from the page, so a long file never holds up typing or scrolling. Uses Shiki: VS Code's own
 * grammars and its Dark+ and Light+ themes. Shiki's JavaScript engine, because the page's security policy has no WASM.
 */
import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import dark from 'shiki/themes/dark-plus.mjs'
import light from 'shiki/themes/light-plus.mjs'
import type { Ask, Line, Reply } from './highlight'

const LOAD: Record<string, () => Promise<any>> = {
  astro: () => import('shiki/langs/astro.mjs'), bat: () => import('shiki/langs/bat.mjs'), c: () => import('shiki/langs/c.mjs'), clojure: () => import('shiki/langs/clojure.mjs'), cmake: () => import('shiki/langs/cmake.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'), csharp: () => import('shiki/langs/csharp.mjs'), css: () => import('shiki/langs/css.mjs'), dart: () => import('shiki/langs/dart.mjs'), diff: () => import('shiki/langs/diff.mjs'),
  docker: () => import('shiki/langs/docker.mjs'), dotenv: () => import('shiki/langs/dotenv.mjs'), elixir: () => import('shiki/langs/elixir.mjs'), erlang: () => import('shiki/langs/erlang.mjs'), fish: () => import('shiki/langs/fish.mjs'), fsharp: () => import('shiki/langs/fsharp.mjs'),
  gdscript: () => import('shiki/langs/gdscript.mjs'), gdshader: () => import('shiki/langs/gdshader.mjs'), glsl: () => import('shiki/langs/glsl.mjs'), go: () => import('shiki/langs/go.mjs'), graphql: () => import('shiki/langs/graphql.mjs'), groovy: () => import('shiki/langs/groovy.mjs'),
  haskell: () => import('shiki/langs/haskell.mjs'), hcl: () => import('shiki/langs/hcl.mjs'), hlsl: () => import('shiki/langs/hlsl.mjs'), html: () => import('shiki/langs/html.mjs'), http: () => import('shiki/langs/http.mjs'), ini: () => import('shiki/langs/ini.mjs'), java: () => import('shiki/langs/java.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'), json: () => import('shiki/langs/json.mjs'), json5: () => import('shiki/langs/json5.mjs'), jsonc: () => import('shiki/langs/jsonc.mjs'), jsonl: () => import('shiki/langs/jsonl.mjs'), jsx: () => import('shiki/langs/jsx.mjs'), julia: () => import('shiki/langs/julia.mjs'),
  kotlin: () => import('shiki/langs/kotlin.mjs'), latex: () => import('shiki/langs/latex.mjs'), less: () => import('shiki/langs/less.mjs'), lua: () => import('shiki/langs/lua.mjs'), luau: () => import('shiki/langs/luau.mjs'), make: () => import('shiki/langs/make.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'), matlab: () => import('shiki/langs/matlab.mjs'), mdx: () => import('shiki/langs/mdx.mjs'), mermaid: () => import('shiki/langs/mermaid.mjs'), nginx: () => import('shiki/langs/nginx.mjs'), nim: () => import('shiki/langs/nim.mjs'), nix: () => import('shiki/langs/nix.mjs'),
  'objective-c': () => import('shiki/langs/objective-c.mjs'), ocaml: () => import('shiki/langs/ocaml.mjs'), perl: () => import('shiki/langs/perl.mjs'), php: () => import('shiki/langs/php.mjs'), postcss: () => import('shiki/langs/postcss.mjs'), powershell: () => import('shiki/langs/powershell.mjs'),
  prisma: () => import('shiki/langs/prisma.mjs'), proto: () => import('shiki/langs/proto.mjs'), python: () => import('shiki/langs/python.mjs'), r: () => import('shiki/langs/r.mjs'), regex: () => import('shiki/langs/regex.mjs'), ruby: () => import('shiki/langs/ruby.mjs'), rust: () => import('shiki/langs/rust.mjs'),
  sass: () => import('shiki/langs/sass.mjs'), scala: () => import('shiki/langs/scala.mjs'), scss: () => import('shiki/langs/scss.mjs'), shellscript: () => import('shiki/langs/shellscript.mjs'), shellsession: () => import('shiki/langs/shellsession.mjs'), solidity: () => import('shiki/langs/solidity.mjs'),
  sql: () => import('shiki/langs/sql.mjs'), svelte: () => import('shiki/langs/svelte.mjs'), swift: () => import('shiki/langs/swift.mjs'), terraform: () => import('shiki/langs/terraform.mjs'), toml: () => import('shiki/langs/toml.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'), typescript: () => import('shiki/langs/typescript.mjs'), vb: () => import('shiki/langs/vb.mjs'), vue: () => import('shiki/langs/vue.mjs'), wgsl: () => import('shiki/langs/wgsl.mjs'), xml: () => import('shiki/langs/xml.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'), zig: () => import('shiki/langs/zig.mjs')
}

/* ---------- Both themes in one ----------
 * Colours are looked up once and stored as a number: a pair of a dark and a light colour. The page has the real
 * colours, so changing the theme needs no colouring again. */

interface Rule { path: string[]; color?: string; font?: string; n: number }
const rulesOf = (t: any): Rule[] =>
  (t.tokenColors ?? t.settings ?? []).flatMap((r: any, n: number) => [r.scope ?? []].flat().flatMap((s: string) => s.split(',')).map((s: string) => ({ path: s.trim().split(/\s+/), color: r.settings.foreground, font: r.settings.fontStyle, n })))

const covers = (rule: string, scope: string): boolean => scope === rule || scope.startsWith(rule + '.')

/** What a theme says about a scope and its parents: the longest match wins, as in VS Code. */
function lookUp(rules: Rule[], path: string[], what: 'color' | 'font'): string | undefined {
  let best: Rule | null = null
  for (const r of rules) {
    if (r[what] === undefined || !covers(r.path[r.path.length - 1], path[path.length - 1])) continue
    let at = path.length - 1
    let ok = true
    for (let i = r.path.length - 2; i >= 0 && ok; i--) {
      do at--
      while (at >= 0 && !covers(r.path[i], path[at]))
      ok = at >= 0
    }
    if (!ok) continue
    const len = (x: Rule) => x.path[x.path.length - 1].split('.').length * 100 + x.path.length
    if (!best || len(r) >= len(best)) best = r
  }
  return best?.[what]
}

const pairs: [string, string][] = [['', '']]
function bothThemes() {
  const [d, l] = [rulesOf(dark), rulesOf(light)]
  const seen = new Map<string, number>()
  const plain = [/^#d4d4d4/i, /^#000000/]
  const rules = new Map<string, { scope: string; settings: { foreground?: string; fontStyle?: string } }>()
  for (const r of [...d, ...l]) {
    const scope = r.path.join(' ')
    if (rules.has(scope)) continue
    const [a, b] = [lookUp(d, r.path, 'color'), lookUp(l, r.path, 'color')]
    // Only weights: italics and underlines would change the width of a line in some fonts.
    const fontStyle = lookUp(d, r.path, 'font')
    let foreground: string | undefined
    if (a || b) {
      const pair: [string, string] = [!a || plain[0].test(a) ? '' : a.slice(0, 7), !b || plain[1].test(b) ? '' : b.slice(0, 7)]
      const key = pair.join().toLowerCase()
      let n = key === ',' ? 0 : seen.get(key)
      if (n === undefined) { n = pairs.push(pair) - 1; seen.set(key, n) }
      foreground = `#${(n + 1).toString(16).padStart(6, '0')}`
    }
    rules.set(scope, { scope, settings: { ...(foreground && { foreground }), ...(fontStyle && { fontStyle }) } })
  }
  return { name: 'both', type: 'dark' as const, colors: { 'editor.foreground': '#000001', 'editor.background': '#ffffff' }, tokenColors: [...rules.values()] }
}

/* ---------- Colouring ---------- */

let made: Promise<HighlighterCore> | null = null
const maker = () => (made ??= createHighlighterCore({ themes: [bothThemes()], langs: [], engine: createJavaScriptRegexEngine({ forgiving: true }) }))
const loading = new Map<string, Promise<void>>()

/** Code that's still being written: how far it's done, to go on from there. */
interface Work { done: string; lines: number; state: any; used: number }
const works = new Map<number, Work>()
let clock = 0

function toLine(tokens: { content: string; color?: string; fontStyle?: number }[]): Line {
  const out: Line = []
  for (const t of tokens) {
    const n = t.content.length
    if (!n) continue
    // Spaces take the style of what's before them: fewer pieces on the page.
    const style = !t.content.trim() && out.length ? out[out.length - 1] : (parseInt(t.color?.slice(1, 7) ?? '1', 16) || 1) - 1 + ((t.fontStyle ?? 0) > 0 ? (t.fontStyle! & 15) * 256 : 0)
    if (out.length && out[out.length - 1] === style) out[out.length - 2] += n
    else out.push(n, style)
  }
  return out
}

const post = (r: Reply) => (self as unknown as { postMessage: (r: Reply) => void }).postMessage(r)
const rest = () => new Promise((r) => setTimeout(r))
/** The newest question for each id, so code that has grown since isn't coloured twice. */
const newest = new Map<number, Ask>()

async function colour(q: Ask): Promise<void> {
  if (!Object.hasOwn(LOAD, q.lang)) throw new Error('Not a language')
  const shiki = await maker()
  let ready = loading.get(q.lang)
  if (!ready) loading.set(q.lang, (ready = LOAD[q.lang]().then((m) => shiki.loadLanguage(m.default))))
  await ready
  let w = works.get(q.id)
  if (!w || !q.code.startsWith(w.done)) works.set(q.id, (w = { done: '', lines: 0, state: undefined, used: 0 }))
  w.used = ++clock
  if (works.size > 40) for (const [id] of [...works].sort((a, b) => a[1].used - b[1].used).slice(0, 20)) works.delete(id)
  const run = (text: string) => shiki.codeToTokensBase(text, { lang: q.lang, theme: 'both', grammarState: w!.state, tokenizeMaxLineLength: 3000 })
  // Whole lines, some at a time so a long file shows up from the top. Then the line that's still being written.
  for (;;) {
    if (newest.get(q.id) !== q) return
    let end = w.done.length
    for (let i = 0; i < 150; i++) {
      const at = q.code.indexOf('\n', end)
      if (at < 0) break
      end = at + 1
    }
    const from = w.lines
    if (end === w.done.length) {
      const tokens = end < q.code.length ? run(q.code.slice(end)) : [[]]
      post({ id: q.id, from, lines: tokens.map(toLine), length: q.code.length, end: true, pairs })
      return
    }
    const tokens = run(q.code.slice(w.done.length, end - 1))
    w.state = shiki.getLastGrammarState(tokens)
    w.lines += tokens.length
    w.done = q.code.slice(0, end)
    post({ id: q.id, from, lines: tokens.map(toLine), length: end, end: false, pairs })
    await rest()
  }
}

let queue = Promise.resolve()
self.onmessage = (e: MessageEvent<Ask>) => {
  const q = e.data
  newest.set(q.id, q)
  queue = queue.then(() => colour(q)).catch(() => post({ id: q.id, from: 0, lines: [], length: 0, end: true, pairs })).then(() => {
    if (newest.get(q.id) === q) newest.delete(q.id)
  })
}
