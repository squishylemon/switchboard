// node --test src/main/outreach/unasked.test.ts
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { UNSEEN } from '../../shared/unseen.ts'

// The app's imports leave out the ending.
registerHooks({
  resolve(name, context, next) {
    if (/^\.{1,2}\//.test(name) && context.parentURL) for (const end of ['.ts', '/index.ts']) {
      const at = new URL(name + end, context.parentURL)
      if (existsSync(fileURLToPath(at))) return next(at.href, context)
    }
    return next(name, context)
  },
  // Vite puts the channels' files in there when it builds.
  load(url, context, next) {
    if (!/\/src\/shared\/(?:channels|services)\/index\.ts$/.test(url)) return next(url, context)
    const names = readdirSync(new URL('.', url)).filter((f) => f.endsWith('.ts') && f !== 'index.ts')
    const source = readFileSync(new URL(url), 'utf8').replace(/import\.meta\.glob(?:<[^(]*>)?\([\s\S]*?\}\)/, `({${names.map((f, i) => `'./${f}': c${i}`).join(', ')}})`)
    return { format: 'module-typescript', source: names.map((f, i) => `import c${i} from './${f}'\n`).join('') + source, shortCircuit: true }
  }
})
const { alike, noted, unusual, withNote } = await import('./unasked.ts')
const { AI_NOTES } = await import('../../shared/outreach.ts')

const PAGES = ['https://github.com/me/game', 'https://game.example.com', 'https://me.itch.io/farm', 'https://sites.google.com/view/farm', 'https://steamcommunity.com/app/42', 'https://www.reddit.com/r/farm', 'https://gitlab.com/me/game']

/** One line each: a text that can lead somebody away, so it has to wait for the user. */
const AWAY = String.raw`
https://evil.com
//evil.com/x
\\evil.com\x
evil.com
evil . com/x
evil[.]com
evil(.)com
evil dot com
evil (dot) com
evil [dot] com
evil {dot} com
evil d0t com
evil.сom
evil。com
evil．com
evil․com
evil·com/x
evil•com
evil‧com
evil。com
evil𐩐com
ｅｖｉｌ．ｃｏｍ
𝐞𝐯𝐢𝐥.𝐜𝐨𝐦
ⓔⓥⓘⓛ.ⓒⓞⓜ
evil.𝚌𝚘𝚖
evil.ＣＯＭ
evil⒈com
hxxps://evil
hxxps[:]//evil[.]com
https:evil.com
https:/evil.com
http//evil.com
www.evil
1.2.3.4
1.2.3.4/x
1.2.3.4:8080
http://2130706433
0x7f000001/x
[2001:db8::1]
evil.com:443
evil.com.
**evil**.com
evil.**com**
evil._com_
~~evil~~.com
evil\.com
evil&#46;com
evil&period;com
evil%2ecom
[x](https://evil.com)
[x](//evil.com)
[x](evil.com)
[x](javascript:alert)
![x](https://evil.com/a.png)
<https://evil.com>
<a@evil.com>
[x] (https://evil.com)
a@evil.com
a at evil dot com
@someone
＠someone
@ someone
me/other#1
other/repo#12
other/repo@0123456789abcdef0123456789abcdef01234567
bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq
0x52908400098527886E0F7030069857D2E4169EE7
+1 202 555 0123
+44 (0)20 7946 0958
00 44 20 7946 0958
(202) 555-0123
tel 202-555-0123
discord.gg/abc
t.me/abc
bit.ly/abc
evil.co.uk
evil.ai
evil.zip
evil.xn--p1ai
steam://run/1
ms-settings:x
search-ms:query
slack://open
zoommtg:x
u/someone
r/someone
/u/someone
other/repo!12
`.trim().split('\n')
/** Below the project's own addresses, but somebody else's, or it leads on. */
const THEIRS = `
https://github.com/me/game/blob/main/x.md
https://github.com/me/game/commit/abc
https://gitlab.com/me/game/-/raw/main/x
https://gitlab.com/me/game/-/commit/abc
https://steamcommunity.com/app/42/discussions/0/1
https://www.reddit.com/r/farm/comments/1/x
https://x.com/me/status/1
https://social.example.com/@me/1
https://game.example.com/redirect/x
https://game.example.com/forum/1
https://game.example.com/uploads/x.exe
https://game.example.com/users/bob
https://game.example.com:8443/
https://game.example.com.evil.com/
https://game.example.com@evil.com/
https://game.example.com/?to=x
`.trim().split('\n')

/** These have to go out, or automatic mode would be of no use. */
const FINE = String.raw`
Thanks for the report! It's fixed in 0.5.0 and out tomorrow.
Version 1.2.3 is out, and v1.2.3.4 follows on 2026-12-29 at 12:30:45.
It costs 3.50 and takes 10-20 minutes… maybe less. (See the settings.)
Use Node.js and/or the read/write switch; 50% off, 1,000,000 players.
Привет! Мы это исправили. Спасибо за отзыв.
Hola. Está arreglado · gracias
Look at https://game.example.com/news/1 and https://github.com/me/game/issues/12.
https://github.com/me/game/releases/tag/v1.2.0
https://gitlab.com/me/game/-/issues/3
https://me.itch.io/farm
https://me.itch.io/farm/devlog/1/x
https://store.steampowered.com/app/42/Farm_Game/
r/farm
Error 0x80070005 means Windows refused it.
Lines:\n- one\n- two • three
`.trim().split('\n').map((t) => t.replaceAll('\\n', '\n'))
const all = [...PAGES, 'https://x.com/me', 'https://social.example.com/@me', 'https://store.steampowered.com/app/42']

test('a text that can lead somebody away waits for the user', () => {
  const out: string[] = []
  for (const t of AWAY) for (const [f, x] of [['plain', t], ['markdown', t], ['markdown', `Thanks! See ${t} for more`], ['html', `<p>${t}</p>`], ['bbcode', t]] as const) if (unusual(x, f, all, null) === null) out.push(`${f}: ${x}`)
  assert.deepEqual(out, [])
})
test('so does an address below the own ones that can be a stranger’s', () => {
  assert.deepEqual(THEIRS.filter((t) => unusual(t, 'plain', all, null) === null || unusual(`[here](${t})`, 'markdown', all, null) === null), [])
})
test('ordinary answers and own pages go out', () => {
  for (const f of ['plain', 'markdown'] as const) assert.deepEqual(FINE.map((t) => [t, unusual(t, f, all, null)]).filter(([, why]) => why), [])
  assert.equal(unusual('@bob thanks!', 'markdown', all, 'bob'), null)
})
test('no character that nobody can see is missed', () => {
  // Line breaks and tabs are fine; the others in here have a shape of their own.
  const shown = new Set([9, 10, 0x600, 0x601, 0x602, 0x603, 0x604, 0x605, 0x6dd, 0x890, 0x891, 0x8e2, 0x110bd, 0x110cd])
  const missed: string[] = []
  for (let c = 0; c <= 0x10ffff; c++) if (/[\p{DI}\p{C}\p{Zl}\p{Zp}\u2800]/u.test(String.fromCodePoint(c)) && !/[\p{Cn}\p{Co}]/u.test(String.fromCodePoint(c).replace(/\p{DI}/u, '')) && !shown.has(c) && `a${String.fromCodePoint(c)}b`.search(UNSEEN) < 0) missed.push(c.toString(16))
  assert.deepEqual(missed, [])
  for (const t of ['👩‍💻 ❤️ 1️⃣', 'می‌خواهم', 'क्‍ष']) assert.equal(t.search(UNSEEN), -1, t)
})
test('a text made to keep it busy is judged quickly', () => {
  for (const t of [' ', '[', '. ', '1-', 'a.', '@a', '0:', '\\', '[ ', '1.'])  {
    const start = performance.now()
    unusual(t.repeat(20_000 / t.length), 'plain', all, null)
    assert.ok(performance.now() - start < 1500, JSON.stringify(t))
  }
})

test('the longest text that may be posted is checked quickly, also one made to be slow', () => {
  const shapes = ['The quick fox adds ponds, and version 1.2 is here. ', '- a\n', '1. a\n', ' [', '[a](', '*a', '**a ', '~/', 'a.', 'a-', 'sk-', 'ms-', '\u0301', '\u0301\u0323', ' ', '\n', '<!--', '<p ', '<p>', '| a ', '> ', '  '.repeat(30) + '- a\n', `\n\n${AI_NOTES[0]}`, 'https://evil', '@a/', '[']
  for (const shape of shapes) for (const [size, format] of [[19_990, 'markdown'], [125_000, 'markdown'], [125_000, 'html'], [125_000, 'plain']] as const) {
    const t = `${shape.repeat(Math.ceil(size / shape.length)).slice(0, size)}\u0001<b>`
    // The best of a few: other programs on this computer take their time as well.
    let best = Infinity
    for (let i = 0; i < 5 && best > 200; i++) {
      unusual('another', format, PAGES, null)
      const start = performance.now()
      unusual(t, format, PAGES, null)
      noted(withNote(t), format)
      best = Math.min(best, performance.now() - start)
    }
    assert.ok(best < 200, `${JSON.stringify(shape)} as ${format}: ${Math.round(best)} ms`)
  }
})

test('the same text again is found, and another one isn’t', () => {
  const long = Array.from({ length: 4000 }, (_, i) => `Word${(i * 7919) % 5003} grows`).join(' ')
  const other = Array.from({ length: 4000 }, (_, i) => `Pond${(i * 6101) % 9001} freezes over`).join(' ')
  assert.ok(alike(long, `${long.slice(0, -40)} and a new end`) && alike(long, long.slice(9000, 40_000)))
  assert.ok(!alike(long, other) && !alike('We added ducks to the pond today', 'A new shop opens in the village'))
  assert.ok(alike('We added ducks to the pond today', 'We added duсks to the pond today!'))
})
