// What the Marketer reads before writing a storyboard. The format itself is in storyboard.ts, and the
// numbers come from there, so they can't go out of date here. What a scene looks like is from
// src/renderer/src/video/draw.ts: change the text when that changes.
//
// It leaves open how a picture gets its reference and where the storyboard goes. Whoever builds the
// Marketer's tools says that in their descriptions.
import { FOCUS, LANGUAGES, LONGEST, MAX, MUSIC, SIZE, STYLES, THEMES, type Storyboard, type Style } from './storyboard'

/** The example in the guide. The references in it belong to no picture. */
export const STORYBOARD_EXAMPLE: Storyboard = {
  version: 1,
  title: 'Tiny Farm devlog 4: day and night',
  description: 'The farm now has a day and a night.\n\nIn this one: the new light, lamps you can place, and what the animals do in the dark.',
  project: 'Tiny Farm',
  shape: 'wide',
  theme: 'dark',
  style: 'clean',
  accent: '#6cc070',
  music: 'calm',
  thumbnail: { picture: '3f9a0c5be1d27748', text: 'Day and night!' },
  scenes: [
    { kind: 'picture', seconds: 6, picture: '3f9a0c5be1d27748', heading: '', move: 'in', focus: 'top-left', caption: 'The sun now goes down over the farm.' },
    { kind: 'title', seconds: 4, heading: 'Day and night', text: 'Devlog 4', picture: null, caption: '' },
    { kind: 'compare', seconds: 7, heading: 'The same field', before: '3f9a0c5be1d27748', after: 'a41be07729cd5f60', beforeLabel: 'Noon', afterLabel: 'Midnight', caption: 'Colours fade, and the lamps come on.' },
    { kind: 'list', seconds: 8, heading: 'At night', items: ['Lamps light the paths', 'Chickens go to bed', 'Owls come out'], caption: 'Everything on the farm knows how late it is.' },
    { kind: 'code', seconds: 9, heading: 'One number runs it all', code: 'time = (time + delta / DAY) % 1\nlight = curve.sample(time)\nlamps.visible = light < 0.3', language: 'gdscript', marked: [3, 3], caption: 'Lamps switch on when the light is low.' },
    { kind: 'end', seconds: 5, heading: 'Which animal should stay up all night?', text: 'Tell us in the comments', caption: '' }
  ]
}

const or = (list: readonly string[]): string => list.map((x) => `"${x}"`).join(', ')

/** What each style suits and looks like: from src/renderer/src/video/styles.ts. */
const STYLE: Record<Style, string> = {
  clean: 'for apps and tools. Pictures in a window, plain letters, quick zooms',
  adventure: 'for games with good-looking screenshots. Pictures fill the screen, big narrow capitals',
  pixel: 'for pixel art and retro games. Pixel letters, text typed into dialogue boxes',
  paper: 'for calm projects, stories and looking back. Prints taped to paper, slow fades. Give each scene a second more',
  loud: 'for big news and Shorts, not for anything serious. Flat colours, huge capitals, leaning pictures'
}

/** One line for each scene: spread out, it's half as long again. */
const example = (): string => {
  const { scenes, ...rest } = STORYBOARD_EXAMPLE
  return `${JSON.stringify(rest).slice(0, -1)},"scenes":[\n${scenes.map((x) => JSON.stringify(x)).join(',\n')}\n]}`
}

/** A function, so that a build that doesn't use it leaves the text out. Every video pays for each word of it, so keep it short. */
export const storyboardGuide = (): string => `# Writing a storyboard for a devlog video

A storyboard is one JSON object. Switchboard makes a video of it, with pictures, text and music. Nobody speaks, so everything has to be seen or read.

## What makes it good

- Show what was really done and works today. Never make up features, numbers or dates.
- Pick the one thing people should remember, and leave out what doesn't help it.
- Start with the best picture: the result, not a logo or a greeting. People decide in the first seconds.
- Show, don't tell. Before and after is the strongest scene there is. Lists and code are for what no picture can show, one of each at most.
- One idea per scene. Mix the kinds, and let short scenes follow long ones.
- End with one thing to do or a question people like to answer.
- 30 to 90 seconds for a wide video, 15 to 40 for a short one. When in doubt, shorter.
- Look closely at every picture and line of code for what nobody should see: names, e-mail addresses, keys, folders, unfinished work. Leave out what has any.

## The video

Every field has to be there, and no others. Without a text it's "", without a picture null, where that's allowed. Texts are one line, except "description" and "code". No HTML, and no < or > in "title" and "description".

| Field | What goes in |
| --- | --- |
| version | 1 |
| title | The title where it's published, up to ${MAX.title} characters. Say what's new, so that somebody who doesn't know the project gets curious |
| description | The text under it there, up to ${MAX.description}, or "". The first line counts most |
| project | The project's name, small on title and end cards, up to ${MAX.project}, or "" |
| shape | "wide" (${SIZE.wide.w}×${SIZE.wide.h}, at most ${LONGEST.wide} seconds) or "short" (${SIZE.short.w}×${SIZE.short.h}, upright, at most ${LONGEST.short} seconds) |
| theme | ${or(THEMES)}: the background |
| style | ${or(STYLES)}: the look of the whole video, see below |
| accent | A colour for lines and marks, like "#6cc070". Take one from the project |
| music | ${or(MUSIC)}. "calm" is slow and warm, "bright" is quicker |
| thumbnail | { "picture": a reference or null, "text": up to ${MAX.thumbnail} characters or "" }. Always 1280×720. 2 to 4 words that add something, not the title again. What matters in the picture should be in its middle: the edges can be cut off or covered |
| scenes | 1 to ${MAX.scenes} of them |

A picture is always a reference of 16 hex digits that Switchboard gave you, never a path or an address.

## The styles

${STYLES.map((s) => `- **${s}**: ${STYLE[s]}.`).join('\n')}

Take the one that suits the project, and keep it for a series. All of them work with both themes. Backgrounds take their colours from the first four pictures, the thumbnail's first: a colourful picture makes a colourful video.

## The scenes

Each has "kind", "seconds" (${MAX.least} to ${MAX.most}) and "caption" (up to ${MAX.caption} characters, or ""). A heading has up to ${MAX.heading}, and only "title" and "end" need one.

- **title**: heading, text (up to ${MAX.text}, or ""), picture (or null). Big words, with the picture next to or behind them.
- **picture**: picture, heading, move, focus. "move" is "in" (closer to "focus"; with a corner, small text in a large screenshot can be read), "out" or "none" (all of it stays in view, for when the edges matter). "focus" is ${or(FOCUS)}. A very long or tall picture is moved past from end to end instead. In "adventure", the heading is on the picture and leaves once it's been read. If the picture has text at the top, leave the heading empty.
- **compare**: heading, before, after, beforeLabel, afterLabel (up to ${MAX.label}, or ""). A line wipes from the first picture to the second, in "adventure" over the whole screen. In "paper" and "loud", a wide second one lands on top of the first, and others are side by side. Both need the same size and the same view.
- **list**: heading, items (1 to ${MAX.items}, up to ${MAX.item} characters each). They appear one by one. Three short ones work best.
- **code**: heading, code (up to ${MAX.codeLines} lines of ${MAX.codeLine} characters), language (${LANGUAGES.join(', ')}), marked (the first and last line to stress, like [2, 4], or null). Only the few lines that matter.
- **end**: heading, text (up to ${MAX.text}, or ""). The text can look like a button, so make it short and something to do.

## Captions

A caption is what a narrator would say, at the bottom of the picture and in the caption file. Say what the picture doesn't: why it matters, or what to look at. Short, whole sentences, the way people speak. Don't repeat the heading. A picture that speaks for itself needs none.

## Time to read

A scene needs at least 1 second, and 1 more for every 3.5 words in its heading, text, items and caption. A line of code counts as two words. If it's too fast you get a hint: cut words before you add seconds. A picture with a lot to see needs more.

## Shorts

Upright or square pictures fill the screen. A wide one is moved past from side to side, unless "move" is "none". Two wide ones in "compare" are one above the other, and lose a little at the top and bottom. Two upright ones are side by side, but in "adventure" a line still wipes over the screen. Show the point in the first scene, without a title scene. Keep code to 38 characters a line.

## An example

\`\`\`json
${example()}
\`\`\`
`
