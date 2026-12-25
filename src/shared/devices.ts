// Which consoles, phones and boards somebody works with, from the tools they use: the emulator they
// start, the file they build, the board they flash. Only from what's really run or opened. The same
// word in a sentence, a search or the name of a source file says nothing.
import { commandsIn, programOf, type Command } from './commands.ts'
import { COMMAND_TOOLS, EDIT_TOOLS } from './tools.ts'

export const DEVICES = [
  'nes', 'snes', 'n64', 'gamecube', 'wii', 'switch', 'gameboy', 'gba', 'ds', '3ds', 'ps1', 'ps2', 'ps3', 'psp', 'genesis', 'saturn', 'dreamcast', 'xbox', 'xbox360',
  'smarttv', 'phone', 'tablet', 'watch', 'raspberrypi', 'arduino', 'vr', 'router'
] as const
export type DeviceId = (typeof DEVICES)[number]

/** Emulators whose name can't be anything else. A program may add to it: pcsx2-qt, duckstation-nogui. */
const EMULATORS: Record<string, DeviceId> = {
  pcsx2: 'ps2', duckstation: 'ps1', epsxe: 'ps1', pcsxr: 'ps1', 'pcsx-redux': 'ps1', rpcs3: 'ps3', ppsspp: 'psp', ppssppwindows: 'psp', ppssppsdl: 'psp', ppssppqt: 'psp',
  'dolphin-emu': 'gamecube', dolphintool: 'gamecube', mgba: 'gba', visualboyadvance: 'gba', vbam: 'gba', melonds: 'ds', desmume: 'ds', citra: '3ds', lime3ds: '3ds', azahar: '3ds', '3dslink': '3ds',
  mednafen: 'saturn', yabause: 'saturn', yabasanshiro: 'saturn', kronos: 'saturn', ymir: 'saturn', flycast: 'dreamcast', redream: 'dreamcast', reicast: 'dreamcast', xemu: 'xbox', cxbx: 'xbox', cxbxr: 'xbox', xenia: 'xbox360',
  snes9x: 'snes', bsnes: 'snes', zsnes: 'snes', mesen: 'nes', fceux: 'nes', nestopia: 'nes', mupen64: 'n64', mupen64plus: 'n64', project64: 'n64', simple64: 'n64',
  sameboy: 'gameboy', gambatte: 'gameboy', bgb: 'gameboy', blastem: 'genesis', picodrive: 'genesis', genesis_plus_gx: 'genesis', ryujinx: 'switch', yuzu: 'switch', suyu: 'switch', nxlink: 'switch'
}
/** Names that are words, people or something else too: only when it's the program that runs. */
const ONLY_AS_PROGRAM = new Set(['kronos', 'ymir', 'citra', 'xenia', 'mesen', 'simple64', 'azahar', 'bgb', 'yuzu'])
/** Emulators of several consoles: the game says which. */
const SEVERAL = new Set(['mednafen', 'mesen', 'dolphin-emu', 'dolphintool', 'mgba', 'bsnes', 'citra', 'genesis_plus_gx', 'picodrive'])

const GAMES: Record<string, DeviceId> = {
  nes: 'nes', fds: 'nes', sfc: 'snes', smc: 'snes', n64: 'n64', z64: 'n64', v64: 'n64', gcm: 'gamecube', gcz: 'gamecube', wbfs: 'wii', nro: 'switch', nsp: 'switch', xci: 'switch',
  gb: 'gameboy', gbc: 'gameboy', gba: 'gba', nds: 'ds', '3dsx': '3ds', cia: '3ds', cci: '3ds', pbp: 'psp', gdi: 'dreamcast', xbe: 'xbox', xex: 'xbox360',
  ino: 'arduino', apk: 'phone', aab: 'phone', wgt: 'smarttv', ipk: 'smarttv'
}
const MODULES: Record<string, DeviceId> = { nes: 'nes', snes: 'snes', snes_faust: 'snes', gb: 'gameboy', gba: 'gba', md: 'genesis', psx: 'ps1', ss: 'saturn' }

const gameOf = (path: string): DeviceId | undefined => GAMES[/\.([a-z0-9]{2,4})$/i.exec(path)?.[1].toLowerCase() ?? '']

/** The emulator a file or folder name stands for: whole, or followed by a version or a flavour. */
function emulator(name: string, program: boolean): string | null {
  const n = name.toLowerCase().replace(/\.(exe|app|appimage|dll|so|log|ini)$/, '').replace(/_libretro$/, '')
  if (program && /^dolphin(-x64)?$/.test(n) && /\.(exe|app)$/i.test(name)) return 'dolphin-emu'
  if (/^dolphin[ -](emulator|x64)$/.test(n)) return 'dolphin-emu'
  const key = Object.hasOwn(EMULATORS, n) ? n : Object.keys(EMULATORS).find((k) => n.startsWith(k) && /^[-_ ]?(v?\d|qt|sdl|gtk|x64|x86|win|nogui|nightly|canary|dev|avx|sse|linux|mac|emu|plus|headless|reloaded|macemu|cli|ui)/.test(n.slice(k.length)))
  return key && (program || !ONLY_AS_PROGRAM.has(key)) ? key : null
}

const isPath = (s: string): boolean => /[\\/]/.test(s) && !/^[a-z][a-z+.-]*:\/\//i.test(s) && (!/\s/.test(s) || /^([a-z]:[\\/]|[.~]?\/)/i.test(s))

/** An emulator's own folder or file in a path. */
function inPath(path: string): string | null {
  if (!isPath(path)) return null
  const parts = path.split(/[\\/]/).filter(Boolean)
  for (const [i, p] of parts.entries()) {
    // A source file about an emulator isn't one: only folders, programs, logs and settings.
    if (i === parts.length - 1 && /\.\w+$/.test(p) && !/\.(exe|app|appimage|dll|log|ini)$/i.test(p)) continue
    const e = emulator(p, false)
    if (e) return e
  }
  return null
}

const consoleOf = (emu: string, args: string[]): DeviceId => {
  const at = args.findIndex((a) => a === '-force_module')
  const module = at >= 0 ? args[at + 1] : undefined
  if (module && Object.hasOwn(MODULES, module)) return MODULES[module]
  const game = SEVERAL.has(emu) ? args.map(gameOf).find(Boolean) : undefined
  if (game) return game
  if (EMULATORS[emu] === 'gamecube' && args.some((a) => /(^|[\\/ ])wii([\\/ ]|$)/i.test(a))) return 'wii'
  return EMULATORS[emu]
}

/** Commands about text: what they mention isn't being used. */
const TEXT = new Set(['echo', 'printf', 'git', 'gh', 'grep', 'rg', 'findstr', 'select-string', 'sed', 'awk', 'write-output', 'write-host', 'ls', 'dir', 'find', 'where', 'which', 'get-childitem', 'cd', 'mkdir', 'rm', 'npm', 'pnpm', 'yarn', 'code'])
const STOPPERS = new Set(['taskkill', 'pkill', 'killall', 'stop-process', 'get-process', 'pgrep'])

/** An Android device, or whatever else runs Android here. */
function android(text: string): DeviceId {
  if (/(^|[^a-z])(android[ _-]?tv|google[ _-]?tv|leanback|fire[ _-]?tv|television)(?![a-z])/i.test(text) || /(^|[_ -])tv([_ -]|$)/im.test(text)) return 'smarttv'
  if (/com\.oculus|\b(quest|vrshell|openxr)\b/i.test(text)) return 'vr'
  if (/\bwear([ _-]?os)?\b/i.test(text)) return 'watch'
  return /\btablet\b/i.test(text) ? 'tablet' : 'phone'
}

function ofCommand(c: Command): (DeviceId | undefined)[] {
  const { program: p, args } = c
  const all = args.join('\n')
  if (TEXT.has(p)) return []
  const emu = emulator(c.path.split(/[\\/]/).pop() ?? '', true) ?? (p === 'dolphin' && args.some((a) => /^(-e|-b|--exec|--batch)\b/.test(a) || gameOf(a)) ? 'dolphin-emu' : null)
  if (emu) return [consoleOf(emu, args)]
  if (STOPPERS.has(p)) return args.map((a) => emulator(a, true)).filter((e) => e !== null).map((e) => EMULATORS[e])
  if (p === 'retroarch') {
    const core = emulator(programOf((args[args.findIndex((a) => a === '-L') + 1] ?? '').replace(/\.(dll|so|dylib)$/i, '')), true)
    return [core ? consoleOf(core, args) : args.map(gameOf).find(Boolean)]
  }
  if (p === 'adb') return [android(all)]
  if (p === 'emulator') return args.some((a) => /^(@|-avd|-list-avds)/.test(a)) ? [android(all)] : []
  if (p === 'xcrun' && args[0] === 'simctl') return [/apple tv/i.test(all) ? 'smarttv' : /apple watch/i.test(all) ? 'watch' : /ipad/i.test(all) ? 'tablet' : 'phone']
  if (p === 'gradlew' || p === 'gradle') return args.some((a) => /(^|:)(install(debug|release)|connected\w*test)$/i.test(a)) ? ['phone'] : []
  if (p === 'tizen' || (p === 'sdb' && /^(connect|devices|shell|install|push|pull|dlog|root|-s)$/.test(args[0] ?? '')) || /^ares-(install|launch|package|inspect|setup-device|device|novacom|shell|log)$/.test(p) || p === 'roku-deploy' || p === 'bsc' && /roku/i.test(all)) return ['smarttv']
  // Roku's remote control answers on this port.
  if ((p === 'curl' || p === 'wget' || p === 'telnet' || p === 'nc') && /:8060\/(keypress|launch|query|install)|(^|\n)\S+\n8085$/i.test(all)) return ['smarttv']
  if (p === 'npx' && /^roku-deploy/m.test(all)) return ['smarttv']
  if (p === 'arduino' || p === 'arduino-cli' || p === 'avrdude' || p === 'platformio' || p === 'pio') return ['arduino']
  if (p === 'rpi-imager' || p === 'raspi-config' || p === 'raspi-gpio' || p === 'pinctrl' || /^(rpicam|libcamera|raspi)-(still|vid|hello)$/.test(p) || p === 'vcgencmd') return ['raspberrypi']
  if (p === 'ssh' || p === 'scp' || p === 'rsync' || p === 'sftp' || p === 'ssh-copy-id') {
    const to = args.filter((a) => !a.startsWith('-') && !/\s/.test(a))
    if (to.some((a) => /^pi@|(^|@)raspberry-?pi\b/i.test(a))) return ['raspberrypi']
    return to.some((a) => /(^|@)(openwrt|dd-wrt|router)(\.(lan|local|home))?(:|$)/i.test(a)) ? ['router'] : []
  }
  if (p === 'vrmonitor' || p === 'vrserver' || p === 'vrstartup') return ['vr']
  return args.map((a) => { const e = inPath(a); return e ? consoleOf(e, args) : gameOf(a) })
}

const SERVERS: Record<string, DeviceId> = { adb: 'phone', android: 'phone', 'mobile-mcp': 'phone', arduino: 'arduino', platformio: 'arduino', roku: 'smarttv', tizen: 'smarttv', webos: 'smarttv', raspberrypi: 'raspberrypi', openwrt: 'router', steamvr: 'vr', dolphin: 'gamecube' }

/** The devices a tool call works with. */
export function devicesOf(name: string, input: any): DeviceId[] {
  let found: (DeviceId | undefined | null)[] = []
  const server = /^mcp__(.+?)__/.exec(name)?.[1].toLowerCase()
  if (COMMAND_TOOLS.has(name)) found = commandsIn(input?.command).flatMap(ofCommand)
  else if (server) {
    const words = [server, ...server.split(/_+|-/)]
    found = words.map((w) => (Object.hasOwn(SERVERS, w) ? SERVERS[w] : EMULATORS[emulator(w, true) ?? '']))
  } else if (EDIT_TOOLS.has(name) || name === 'Read') {
    const path = String(input?.file_path ?? '')
    const emu = inPath(path)
    found = [emu ? EMULATORS[emu] : gameOf(path)]
  }
  return [...new Set(found.filter((d): d is DeviceId => !!d))]
}
