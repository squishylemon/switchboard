// Workers think up their own desks: one small request to Claude, without tools, in the worker's voice.
import { roleName, TOYS, TRAITS, type Toy, type Worker, type Workspace } from '../shared/office'
import type { Account, TokenUsage } from '../shared/types'
import { ClaudeProcess } from './cli'
import { cliEnv, dataDir } from './paths'
import { toTokenUsage } from './sessions'

const PROMPT = `Design the desk you'd like to work at, to your own taste. It should show who you are, so be specific and don't play safe. Colours are "#rrggbb" and should go together, with enough contrast that keys show up on the keyboard and text in the editor.

Answer with one JSON object and nothing else:
{
  "monitors": "single" | "dual" | "stacked" | "ultrawide" | "portrait" | "triple" | "laptop" | "crt",
  "bezel": colour of the monitors,
  "editor": [background, text, code colour 1, code colour 2, code colour 3],
  "keyboard": { "size": "full" | "compact" | "split" | "tiny", "case": colour, "keys": colour, "accent": colour of a few special keys, "glow": colour or null },
  "mouse": { "shape": "classic" | "gaming" | "ball" | "vertical", "color": colour, "accent": colour },
  "pad": { "wide": true | false, "colors": [colour 0, colour 1, colour 2], "art": your own drawing for the mousepad as 8 strings of exactly 16 digits, each 0, 1 or 2 for one of the pad's colours; draw something recognisable that means something to you },
  "mug": colour,
  "lamp": "none" | "arm" | "lava" | "moon" | "banker",
  "plant": "none" | "cactus" | "succulent" | "bonsai" | "flower",
  "toys": up to 4 of ${TOYS.map((t) => `"${t}"`).join(', ')},
  "desk": { "style": "plain" | "oak" | "glass" | "steel" | "standing" | "gaming", "color": colour of the desk top },
  "chair": { "style": "basic" | "stool" | "mesh" | "ball" | "leather" | "gaming", "color": colour },
  "controller": { "style": "pad" | "retro" | "stick", "color": colour } or null,
  "headset": { "style": "buds" | "over" | "gaming", "color": colour } or null,
  "strip": colour of a light strip behind the desk, or null,
  "motto": up to 22 characters for the sticky note on your monitor
}`

const COLOR = /^#[0-9a-f]{6}$/i

/** What came back, with anything that isn't usable taken from `fallback`. */
export function asWorkspace(raw: any, fallback: Workspace): Workspace {
  const color = (v: unknown, or: string) => (typeof v === 'string' && COLOR.test(v) ? v.toLowerCase() : or)
  const maybe = (v: unknown, or: string | null) => (v === null ? null : typeof v === 'string' && COLOR.test(v) ? v.toLowerCase() : or)
  const one = <T extends string>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or)
  const f = fallback
  const art = Array.isArray(raw?.pad?.art) ? raw.pad.art.map(String) : []
  const drawn = art.length === 8 && art.every((r: string) => /^[012]{16}$/.test(r)) && new Set(art.join('')).size > 1
  // null means they'd rather not have one; anything unreadable keeps what there was.
  const styled = <T extends string>(v: any, of: readonly T[], or: { style: T; color: string } | null) =>
    v === null ? null : of.includes(v?.style) ? { style: v.style as T, color: color(v.color, or?.color ?? '#5c6484') } : or
  return {
    desk: styled(raw?.desk, ['plain', 'oak', 'glass', 'steel', 'standing', 'gaming'], f.desk) ?? f.desk,
    chair: styled(raw?.chair, ['basic', 'stool', 'mesh', 'ball', 'leather', 'gaming'], f.chair) ?? f.chair,
    controller: styled(raw?.controller, ['pad', 'retro', 'stick'], f.controller),
    headset: styled(raw?.headset, ['buds', 'over', 'gaming'], f.headset),
    monitors: one(raw?.monitors, ['single', 'dual', 'stacked', 'ultrawide', 'portrait', 'triple', 'laptop', 'crt'], f.monitors),
    bezel: color(raw?.bezel, f.bezel),
    editor: f.editor.map((c, i) => color(raw?.editor?.[i], c)) as Workspace['editor'],
    keyboard: {
      size: one(raw?.keyboard?.size, ['full', 'compact', 'split', 'tiny'], f.keyboard.size),
      case: color(raw?.keyboard?.case, f.keyboard.case),
      keys: color(raw?.keyboard?.keys, f.keyboard.keys),
      accent: color(raw?.keyboard?.accent, f.keyboard.accent),
      glow: maybe(raw?.keyboard?.glow, f.keyboard.glow)
    },
    mouse: { shape: one(raw?.mouse?.shape, ['classic', 'gaming', 'ball', 'vertical'], f.mouse.shape), color: color(raw?.mouse?.color, f.mouse.color), accent: color(raw?.mouse?.accent, f.mouse.accent) },
    pad: {
      wide: typeof raw?.pad?.wide === 'boolean' ? raw.pad.wide : f.pad.wide,
      pattern: drawn ? 'art' : one(raw?.pad?.pattern, ['plain', 'stripes', 'checker', 'waves', 'dots', 'sunset'], f.pad.pattern),
      colors: f.pad.colors.map((c, i) => color(raw?.pad?.colors?.[i], c)) as Workspace['pad']['colors'],
      art: drawn ? art : raw?.pad?.pattern && raw.pad.pattern !== 'art' ? null : f.pad.art
    },
    mug: color(raw?.mug, f.mug),
    lamp: one(raw?.lamp, ['none', 'arm', 'lava', 'moon', 'banker'], f.lamp),
    plant: one(raw?.plant, ['none', 'cactus', 'succulent', 'bonsai', 'flower'], f.plant),
    toys: Array.isArray(raw?.toys) ? [...new Set(raw.toys.filter((t: any) => TOYS.includes(t)) as Toy[])].slice(0, 4) : f.toys,
    strip: maybe(raw?.strip, f.strip),
    motto: typeof raw?.motto === 'string' && raw.motto.trim() ? raw.motto.replace(/\s+/g, ' ').trim().slice(0, 24) : f.motto
  }
}

/** Ask Claude, as this worker. Rejects when nothing usable comes back. */
export async function designDesk(claude: string, acc: Account, w: Worker, before: Workspace | null): Promise<{ desk: Workspace; usage: TokenUsage | undefined }> {
  const p = new ClaudeProcess(claude, { accountId: acc.id, cwd: dataDir(), sessionId: null, resume: false, probe: true, model: 'haiku', tools: '' }, cliEnv(acc.dir))
  p.on('control', (m) => p.respondError(m.request_id, 'Nobody is here to answer'))
  try {
    await p.request('initialize', {
      systemPrompt: `You are ${w.name}, the ${roleName(w.role)} at a small game and software studio. About you: ${w.traits.map((t) => TRAITS[t]).join(', ')}. You're moving in to your own desk.`
    }, 45000)
    const done = new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Thinking up a desk took too long')), 90_000)
      p.on('message', (m) => m.type === 'result' && (clearTimeout(timer), resolve(m)))
      p.on('exit', () => (clearTimeout(timer), reject(new Error('Claude Code stopped'))))
    })
    p.sendUser(before ? `${PROMPT}\n\nYou've had this desk for a while and want a change. The old one: ${JSON.stringify(before)}` : PROMPT)
    const m = await done
    const text = String(m.result ?? '')
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
    if (m.is_error || !json) throw new Error(text.slice(0, 200) || 'No answer')
    return { desk: asWorkspace(JSON.parse(json), w.wish), usage: toTokenUsage(m.usage) }
  } finally {
    p.close(1500)
  }
}
