// Step-by-step instructions for setting something up on another site, with pictures that are drawn from data.
// Each channel and each service has a file in src/shared/guides/, with the same name. A picture is a simplified page:
// only what's needed to find the place, no logos, no real accounts and nothing that looks like a real key.

export type Mark = { /** What to click or fill in. It's framed and gets the number of its step. */ mark?: true }
export type Part = Mark &
  (
    | { is: 'title' | 'text' | 'button' | 'item' | 'tab' | 'link'; label: string }
    /** Text the page has there that doesn't matter. */
    | { is: 'bars'; count: number }
    /** `value` is an example. `hidden`: dots, for a key or a password. */
    | { is: 'field'; label: string; value?: string; hidden?: true }
    | { is: 'switch' | 'tick' | 'choice'; label: string; on: boolean }
    /** Next to each other. */
    | { is: 'row'; parts: Part[] }
    /** A window on the page, or a card. */
    | { is: 'box'; parts: Part[] }
  )

export interface Page {
  /** Its address without https://, or the name of the program. */
  at: string
  /** The menu at the side. */
  menu?: Part[]
  parts: Part[]
}

export interface Step {
  /** One thing to do, with the names as they are on the page, in “ ”. */
  text: string
  /** The page it's on, if everybody has it at the same address. */
  url?: string
  /** What helps with this step only. */
  note?: string
  /** What the platform's help doesn't say. It's shown, so nobody looks for a name that may be another one. */
  unsure?: string
  pic: Page
}

export interface Guide {
  /** The day the steps were compared with the platform's own help. */
  checked: string
  /** Where: only the platform's own pages, or its own code. */
  sources: string[]
  /** The platform has no help about this that could be read: the steps say less, and the window says so. */
  noHelp?: true
  /** What to have or know before starting. */
  before?: string
  steps: Step[]
  /** How to see that it worked. */
  works: string
  /** What goes wrong most often: what one sees, and what helps. */
  problems: { see: string; fix: string }[]
  /** For a platform a service goes to: the way there, instead of `steps`. */
  through?: Step[]
  /** Another way, or something that's only needed sometimes. */
  more?: { title: string; steps: Step[] }[]
}

export const here = <T extends Part>(p: T): T => ({ ...p, mark: true })
export const title = (label: string): Part => ({ is: 'title', label })
export const text = (label: string): Part => ({ is: 'text', label })
export const bars = (count = 2): Part => ({ is: 'bars', count })
export const button = (label: string): Part => ({ is: 'button', label })
/** A line of a menu or list. */
export const item = (label: string): Part => ({ is: 'item', label })
export const tab = (label: string): Part => ({ is: 'tab', label })
export const link = (label: string): Part => ({ is: 'link', label })
export const field = (label: string, value?: string): Part => ({ is: 'field', label, value })
export const secret = (label: string): Part => ({ is: 'field', label, hidden: true })
export const toggle = (label: string, on: boolean): Part => ({ is: 'switch', label, on })
export const tick = (label: string, on: boolean): Part => ({ is: 'tick', label, on })
export const choice = (label: string, on: boolean): Part => ({ is: 'choice', label, on })
export const row = (...parts: Part[]): Part => ({ is: 'row', parts })
export const box = (...parts: Part[]): Part => ({ is: 'box', parts })
export const page = (at: string, ...parts: Part[]): Page => ({ at, parts })
export const withMenu = (at: string, menu: Part[], ...parts: Part[]): Page => ({ at, menu, parts })
/** Switchboard's own form. */
export const ours = (...parts: Part[]): Page => page('Switchboard', ...parts)

const NAMES = { title: 'the heading', text: 'the text', button: 'the button', item: 'the entry', tab: 'the tab', link: 'the link', field: 'the field', switch: 'the switch', tick: 'the box', choice: 'the choice' } as const
/** All the parts, also the ones inside others. */
export const partsOf = (p: Page): Part[] => {
  const all = (list: Part[]): Part[] => list.flatMap((x) => (x.is === 'row' || x.is === 'box' ? [x, ...all(x.parts)] : [x]))
  return all([...(p.menu ?? []), ...p.parts])
}
/** The picture in words. */
export function inWords(p: Page, step: number): string {
  const name = (x: Part) => (x.is === 'row' || x.is === 'box' ? 'the framed part' : x.is === 'bars' ? 'the text' : `${NAMES[x.is]} “${x.label}”${x.is === 'switch' || x.is === 'tick' || x.is === 'choice' ? `, ${x.on ? 'on' : 'off'}` : ''}`)
  const marked = partsOf(p).filter((x) => x.mark).map(name)
  const heading = partsOf(p).find((x) => x.is === 'title')
  return `Simplified drawing of ${p.at}${heading && heading.is === 'title' && !heading.mark ? `, “${heading.label}”` : ''}. Marked with ${step}: ${marked.join(' and ')}.`
}

/* ---------- Steps that many platforms share ---------- */

/** By hand, the first two: take the text along. `first`: what is pasted first, for a draft that also has a title. */
export const takeText = (first?: 'title' | 'text'): Step[] => {
  const [now, later] = first === 'title' ? ['title', 'text'] : ['text', 'title']
  return [
    { text: 'In Switchboard, open the draft under “Outbox” and click “Approve”.', note: 'Nothing goes out with that. The steps for posting it yourself appear.', pic: ours(title('Outbox'), text('Waiting for you'), bars(), here(button('Approve'))) },
    {
      text: `Click “Copy the ${now}”, then “Open the page”.`, note: first && `There’s also “Copy the ${later}”. Come back for it when you’ve pasted the ${now}.`,
      pic: ours(title('Post it yourself'), here(button('Open the page')), ...(first ? ['title', 'text'] : ['text']).map((w) => (w === now ? here(button(`Copy the ${w}`)) : button(`Copy the ${w}`))))
    }
  ]
}
/** By hand, the last one. */
export const saySo: Step = { text: 'Go back to Switchboard and click “I posted it”.', note: 'Then nobody in the studio suggests the same post again.', pic: ours(title('Post it yourself'), button('Open the page'), button('Copy the text'), here(button('I posted it'))) }
export const POSTED = 'You see the post on the platform, and the draft in Switchboard says “Out”.'

/** Through Buffer or Zernio. `first`: what the platform wants before that. `allow`: what to look out for on its page. */
export const throughService = (name: string, first: Step[] = [], allow?: string): Step[] => [
  ...first,
  { text: 'In Switchboard, connect Buffer or Zernio under “One key for several platforms”.', note: 'Each has its own steps there. You only do this once for all platforms.', pic: ours(title('One key for several platforms'), here(item('Buffer')), item('Zernio')) },
  {
    text: `In Buffer, open “Channels” and connect ${name}.`, url: 'https://publish.buffer.com/settings/channels', note: 'In Zernio, it’s “Connections”, then “New connection”.', unsure: 'the name of the button in Buffer. We could only read Buffer’s help through a search.',
    pic: withMenu('publish.buffer.com/settings/channels', [here(item('Channels')), item('API')], title('Channels'), item(name), bars())
  },
  { text: `Sign in to ${name} on the page that opens, and allow the access.`, note: allow, unsure: `the names on this page. They come from ${name} and can change.`, pic: page(`${name} in your browser`, title('Allow access?'), bars(3), here(button('Allow'))) },
  { text: 'Back in Switchboard, open the service and click “Look again”.', pic: ours(title('Buffer'), text('Which accounts does this project use?'), bars(), here(button('Look again'))) },
  { text: `Tick your account for ${name}.`, note: 'If it isn’t in the list, connect it in the service first and look again.', pic: ours(title('Buffer'), text('Which accounts does this project use?'), here(tick(`${name}: your account`, true)), button('Use these accounts')) },
  { text: 'Click “Use these accounts”.', note: `Then it says “Connected” next to ${name}, and “Goes out as” shows your account.`, pic: ours(title('Buffer'), tick(`${name}: your account`, true), here(button('Use these accounts'))) }
]
