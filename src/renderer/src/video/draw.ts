/**
 * Draws a storyboard, frame by frame: the same frame looks the same every time, whatever came before.
 * It only needs a canvas and the pictures, so a preview can use it as well.
 * The scenes are here; what the styles look like is in styles.ts.
 */
import { cuesOf, FPS, SIZE, type CodeScene, type CompareScene, type Focus, type ListScene, type PictureRef, type PictureScene, type Scene, type Storyboard } from '../../../shared/storyboard'
import { alpha, clear, Glance, inkOn, mix } from './colours'
import { chance, clamp, cover, DOT, ease, layer, lookOf, notched, round, scribble, type Box, type Ink, type Look, type Painter } from './styles'
import { fit, MONO, shades, write, type Fitted, type G, type Shade } from './text'

export type Pictures = (ref: PictureRef) => ImageBitmap

/** What every scene is drawn with. */
interface Stage { s: Storyboard; w: number; h: number; short: boolean; look: Look; ink: Ink; i: number; g: G; pictures: Pictures; /** Small pictures of the project. */ views: OffscreenCanvas[]; all: Box; caption: Box }

/** Where things go. Shorts keep the top, the right and the bottom clear of what the apps lay over them. */
function areaOf(s: Storyboard, scene: Scene): { all: Box; caption: Box } {
  const { w, h } = SIZE[s.shape]
  if (s.shape === 'short') {
    const caption = { x: 70, y: 1330, w: w - 200, h: 200 }
    return { all: { x: 70, y: 190, w: w - 140, h: (scene.caption ? 1300 : 1500) - 190 }, caption }
  }
  return { all: { x: 100, y: 64, w: w - 200, h: (scene.caption ? 890 : h - 64) - 64 }, caption: { x: 260, y: 910, w: w - 520, h: 134 } }
}
const middle = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]
/** Draws leaning around the middle of a box. */
function leaning(g: G, b: Box, angle: number, draw: () => void): void {
  if (!angle) return draw()
  const [x, y] = middle(b)
  g.save(); g.translate(x, y); g.rotate(angle); g.translate(-x, -y)
  draw()
  g.restore()
}

/* ---------- Text ---------- */

function captions(st: Stage, scene: Scene): Painter {
  const { s, look, ink, short, caption: b, g } = st
  const plain = s.style === 'paper' || s.style === 'adventure'
  const pad = plain ? 10 : 30
  const face = look.faces.note
  /** On the bright sky of a light one, rather than on a picture. */
  const day = s.theme === 'light' && !fills(st, scene)
  const cues = cuesOf(scene).map((c) => ({ ...c, f: fit(g, face, c.text, { w: b.w - pad * 2, h: b.h - 24, most: short ? 52 : s.style === 'pixel' ? 50 : 46, least: 28, lines: short ? 3 : 2, even: true }) }))
  /** With the one word that's being said marked. */
  const spoken = (g: G, f: Fitted, k: number, x: number, y: number) => {
    let left = Math.floor(clamp(k * 1.05, 0, 0.999) * f.letters)
    for (const [n, line] of f.lines.entries()) {
      const words = line.split(' ')
      let from = 0
      for (const word of words) {
        if (left >= from && left <= from + word.length) {
          const [a, wide] = [g.measureText(line.slice(0, from)).width, g.measureText(word).width]
          g.fillStyle = ink.mark
          round(g, { x: x - f.widths[n] / 2 + a - 9, y: y + n * f.lead + 2, w: wide + 18, h: f.lead - 4 }, 8); g.fill()
          g.fillStyle = ink.onMark
          g.fillText(word, x - f.widths[n] / 2 + a, y + n * f.lead + f.lead * 0.5 + f.size * 0.35)
          return
        }
        from += word.length + 1
      }
      left -= line.length
    }
  }
  return (g, t) => {
    const c = cues.find((c) => t < c.to) ?? cues.at(-1)
    if (!c) return
    const { f } = c
    const [w, h] = [f.width + pad * 2, f.height + 24]
    const box = { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h }
    const [x, y] = [box.x + w / 2, box.y + 12]
    switch (s.style) {
      case 'clean':
        g.fillStyle = 'rgba(14,14,20,0.88)'
        round(g, box, 18); g.fill()
        return write(g, f, x, y, { color: '#ffffff', align: 'center' })
      case 'adventure':
        return write(g, f, x, y, day ? { color: ink.text, align: 'center', stroke: [9, 'rgba(255,255,255,0.85)'] } : { color: '#ffffff', align: 'center', stroke: [9, 'rgba(8,7,12,0.9)'] })
      case 'pixel':
        look.frame(g, { x: box.x - 12, y: box.y - 6, w: w + 24, h: h + 12 }, st.i, true)
        return write(g, f, box.x + pad, y, { color: ink.onCard, letters: 4 + (t - c.from) * Math.max(60, (f.letters * 2) / (c.to - c.from)) })
      case 'paper':
        g.globalAlpha = clamp((t - c.from) / 0.4 + (c.from ? 0 : 1))
        write(g, f, x, y, { color: ink.text, align: 'center' })
        g.globalAlpha = 1
        return
      case 'loud':
        g.fillStyle = '#141418'
        round(g, box, 12); g.fill()
        write(g, f, x, y, { color: '#ffffff', align: 'center' })
        return spoken(g, f, (t - c.from) / (c.to - c.from), x, y)
    }
  }
}

/** A scene's heading at the top, and what's left below it. */
function headed(st: Stage, heading: string, light = false): { rest: Box; draw: Painter; wide: number; tall: number } {
  const { s, look, ink, all, short, i } = st
  if (!heading) return { rest: all, draw: () => {}, wide: 0, tall: 0 }
  const inset = { clean: 0, adventure: 34, pixel: 44, paper: 0, loud: 28 }[s.style]
  const f = fit(st.g, look.faces.head, heading, { w: all.w - inset * 2, h: short ? 210 : 150, most: short ? 88 : 82, least: 34, lines: 2, even: true, whole: true })
  const middling = s.style === 'paper'
  const tall = f.height + { clean: 10, adventure: 10, pixel: 44, paper: 24, loud: 26 }[s.style]
  const b: Box = { x: middling ? all.x + (all.w - f.width) / 2 : all.x, y: all.y, w: f.width + inset * 2, h: tall }
  const color = light ? '#ffffff' : ink.text
  return {
    wide: b.w, tall,
    rest: { ...all, y: all.y + tall + 26, h: all.h - tall - 26 },
    draw: (g, _t, u) => look.enter(g, u, 0, b, () => {
      switch (s.style) {
        case 'clean': return write(g, f, b.x, b.y, { color })
        case 'adventure':
          g.fillStyle = light ? clear(s.accent, '#141418') : ink.mark
          g.beginPath(); g.moveTo(b.x + 12, b.y + 8); g.lineTo(b.x + 24, b.y + 8); g.lineTo(b.x + 12, b.y + f.height - 6); g.lineTo(b.x, b.y + f.height - 6); g.fill()
          return write(g, f, b.x + inset, b.y, { color, stroke: light ? [8, 'rgba(8,7,12,0.75)'] : undefined })
        case 'pixel':
          notched(g, b, DOT, ink.line); notched(g, { x: b.x + 6, y: b.y + 6, w: b.w - 12, h: b.h - 12 }, DOT, ink.mark)
          return write(g, f, b.x + inset, b.y + 22, { color: ink.onMark })
        case 'paper':
          write(g, f, b.x + b.w / 2, b.y, { color, align: 'center' })
          return scribble(g, b.x + b.w * 0.2, b.y + f.height + 10, b.w * 0.6, ease((u - 0.4) / 0.9), ink.mark, 5, i)
        case 'loud':
          leaning(g, b, -look.lean(i) * 0.5, () => {
            g.fillStyle = '#141418'; g.fillRect(b.x, b.y, b.w, b.h)
            write(g, f, b.x + inset, b.y + 13, { color: '#ffffff' })
          })
      }
    })
  }
}

/* ---------- Pictures ---------- */

const POINT: Record<Focus, [number, number]> = { center: [0.5, 0.5], top: [0.5, 0], bottom: [0.5, 1], left: [0, 0.5], right: [1, 0.5], 'top-left': [0, 0], 'top-right': [1, 0], 'bottom-left': [0, 1], 'bottom-right': [1, 1] }
/** A picture is never blown up more than this. */
const GROW = 6

/** A picture at about the size it's drawn at, `scale` times its own. Small ones stay crisp: most are pixel art or icons. */
function sized(p: ImageBitmap | OffscreenCanvas, scale: number): OffscreenCanvas {
  let from: ImageBitmap | OffscreenCanvas = p
  // Halving it step by step keeps thin lines that one big step would drop.
  for (let k = scale; k < 0.5; k *= 2) {
    const [c, g] = layer(from.width / 2, from.height / 2)
    g.drawImage(from, 0, 0, c.width, c.height)
    from = c
  }
  const k = scale > 1.5 ? Math.ceil(scale) : scale > 1 ? 1 : scale
  const [c, g] = layer(p.width * k, p.height * k)
  g.imageSmoothingEnabled = scale <= 1.5
  g.drawImage(from, 0, 0, c.width, c.height)
  return c
}

/** The frame a picture gets in `area`: its own shape, unless that would leave only a thin strip. `least`: how narrow it may be, width by height. */
function frameFor(p: ImageBitmap | OffscreenCanvas, area: Box, most = Infinity): { box: Box; pan: 'x' | 'y' | null } {
  const own = p.width / p.height
  const shape = area.w / area.h
  const [low, high] = [shape * 0.35, Math.min(shape * 3, most)]
  const ratio = clamp(own, Math.min(low, high), high)
  let w = Math.min(area.w, area.h * ratio)
  const seen = own > high ? w / ratio / p.height : w / p.width
  if (seen > GROW) w *= GROW / seen
  const h = w / ratio
  return { box: { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }, pan: own < low * 0.98 ? 'y' : own > high * 1.02 ? 'x' : null }
}

/** A picture in its frame, ready to be drawn again and again. */
interface Mounted { outer: Box; box: Box; draw: (g: G, at: [number, number], zoom: number) => void; pan: 'x' | 'y' | null }
function mount(st: Stage, p: ImageBitmap | OffscreenCanvas, area: Box, o: { most?: number; /** Fill the area, if that cuts off only a little. */ fill?: boolean; closer?: number; lean?: number; right?: boolean } = {}): Mounted {
  const { look, i } = st
  const [top, side, bottom] = look.edge
  const lean = o.lean ?? look.lean(i)
  const space = { x: area.x + side, y: area.y + top, w: area.w - side * 2, h: area.h - top - bottom }
  // The corners of a leaning one stay in the area as well
  const more = lean ? (frameFor(p, space, o.most).box.w * Math.abs(Math.sin(lean))) / 2 : 0
  const { box, pan } = frameFor(p, { ...space, y: space.y + more, h: space.h - more * 2 }, o.most)
  if (o.fill) {
    const [w, h] = [area.w - side * 2, area.h - top - bottom]
    const wide = Math.min(w, box.w * 1.25)
    if (box.h >= h - more * 2 - 1) { box.x = area.x + side + (w - wide) / 2; box.w = wide }
  }
  if (o.right) box.x = area.x + area.w - side - box.w
  for (const k of ['x', 'y', 'w', 'h'] as const) box[k] = Math.round(box[k])
  const outer = { x: box.x - side, y: box.y - top, w: box.w + side * 2, h: box.h + top + bottom }
  // It leans in the layer already, so that it's only copied for every frame.
  const room = 100 + Math.ceil(Math.max(outer.w, outer.h) * Math.abs(Math.sin(lean)) / 2)
  const [under, u] = layer(outer.w + room * 2, outer.h + room * 2)
  u.translate(room - outer.x, room - outer.y)
  leaning(u, outer, lean, () => look.frame(u, outer, i, false))
  const near = sized(p, Math.max(box.w / p.width, box.h / p.height) * (1 + (o.closer ?? 0) * 0.7))
  const r = look.radius * (look.edge[1] ? 0.3 : 1)
  return {
    outer, box, pan,
    draw: (g, at, zoom) => {
      g.drawImage(under, outer.x - room, outer.y - room)
      // Clipping at an angle is slow, and those frames have next to no round corners.
      if (lean) return leaning(g, outer, lean, () => cover(g, near, box, at, zoom))
      g.save()
      g.beginPath()
      g.roundRect(box.x, box.y, box.w, box.h, look.edge[1] ? r : [0, 0, r, r])
      g.clip()
      cover(g, near, box, at, zoom)
      g.restore()
    }
  }
}
/** Shows one that's cut off from one end to the other, ending where the eye should. What's in the middle never leaves the view. */
const along = (pan: 'x' | 'y', k: number, focus: Focus): [number, number] => {
  const e = ease((k - 0.06) / 0.84)
  if (focus === 'center' && pan === 'x') return [0.2 + 0.6 * e, 0.5]
  const back = pan === 'x' ? focus.endsWith('left') : focus.startsWith('top')
  const v = back && focus !== 'top' && focus !== 'left' ? 1 - e : e
  return pan === 'y' ? [0.5, v] : [v, 0.5]
}

/** How much closer a picture gets that's drawn at `scale`: a large screenshot by more, until small letters in it can be read. */
const reach = ({ look, short }: Stage, scale: number, focus: Focus) => Math.max(look.closer, Math.min((short ? 1.8 : 1.45) / scale - 1, focus === 'center' ? 0.35 : 1))
/** A picture's shape, width by height. */
const shapeOf = (p: ImageBitmap) => p.width / p.height

/** Dark at the bottom, and a little at the top, so that text can be read on any picture. */
function shade(w: number, h: number, from: number, strength: number, top: number): OffscreenCanvas {
  const [c, g] = layer(w, h)
  const lin = g.createLinearGradient(0, h * from, 0, h)
  lin.addColorStop(0, 'rgba(8,7,12,0)'); lin.addColorStop(0.55, `rgba(8,7,12,${strength * 0.75})`); lin.addColorStop(1, `rgba(8,7,12,${strength})`)
  g.fillStyle = lin
  g.fillRect(0, h * from, w, h)
  if (top) {
    const t = g.createLinearGradient(0, 0, 0, h * 0.3)
    t.addColorStop(0, `rgba(8,7,12,${top})`); t.addColorStop(1, 'rgba(8,7,12,0)')
    g.fillStyle = t
    g.fillRect(0, 0, w, h * 0.3)
  }
  return c
}

/** In a game's own style the picture is everything, if it's large enough and nothing important is lost. */
function fills({ s, short, w, h, pictures }: Stage, scene: Scene): boolean {
  const all = picturesIn(scene).map(pictures)
  if (s.style !== 'adventure' || !all.length || all.some((p) => Math.max(w / p.width, h / p.height) > GROW)) return false
  const own = all.map(shapeOf)
  if (scene.kind === 'compare') return Math.max(...own) / Math.min(...own) < 1.03 && own.every((n) => (short ? n < 0.7 : n > 1.5 && n < 2))
  return scene.kind === 'title' || (scene.kind === 'picture' && scene.move !== 'none' && own.every((n) => (short ? n < 2.4 : n > 1.3 && n < 2.4)))
}
/** What makes text readable on a picture that fills everything. The heading leaves once it's been read, so that the whole picture is seen. */
function over(st: Stage, scene: Scene & { heading: string }, top: Painter): Painter {
  const { w, h, short } = st
  const low = shade(w, h, short ? 0.55 : 0.7, scene.caption ? 0.85 : 0.3, 0)
  const high = shade(w, h, 1, 0, scene.heading ? 0.75 : 0.25)
  const read = 2 + scene.heading.split(' ').length / 3
  const away = scene.seconds > read + 1.5 ? read : Infinity
  return (g, t, u) => {
    g.drawImage(low, 0, 0)
    const k = 1 - ease((u - away) / 0.6)
    if (k <= 0) return
    g.save()
    g.globalAlpha *= k
    g.drawImage(high, 0, 0, w, h * 0.3, 0, 0, w, h * 0.3)
    top(g, t, u)
    g.restore()
  }
}

function picture(st: Stage, scene: PictureScene): Painter {
  const { s, look, short, w, h, pictures } = st
  const p = pictures(scene.picture)
  const at = POINT[scene.focus]
  const own = shapeOf(p)
  const far = (t: number, by: number) => (scene.move === 'none' ? 1 : 1 + by * (scene.move === 'in' ? look.zoom(t, scene.seconds) : 1 - look.zoom(t, scene.seconds)))
  /** Past a picture that's cut off, and closer to where it ends. */
  const past = (pan: 'x' | 'y', t: number, by: number): [[number, number], number] => {
    const v = along(pan, t / scene.seconds, scene.focus)
    if (scene.move !== 'in' || !/right|bottom|-/.test(scene.focus)) return [v, 1]
    return [pan === 'x' ? [v[0], at[1]] : [at[0], v[1]], 1 + by * ease((t / scene.seconds - 0.3) / 0.5)]
  }
  if (fills(st, scene)) {
    const top = headed(st, scene.heading, true)
    const whole = { x: 0, y: 0, w, h }
    const scale = Math.max(w / p.width, h / p.height)
    const by = reach(st, scale, scene.focus)
    const near = sized(p, scale * (1 + by * 0.6))
    const text = over(st, scene, top.draw)
    const pan = short && own > 0.75
    return (g, t, u) => {
      cover(g, near, whole, ...(pan ? past('x', t, by) : [at, far(t, by)] as const))
      text(g, t, u)
    }
  }
  const top = headed(st, scene.heading)
  const back = look.backdrop(st.i)
  const most = short && scene.move !== 'none' ? Math.max(1, own * 0.45) : undefined
  const { box } = frameFor(p, top.rest, most)
  const by = reach(st, Math.max(box.w / p.width, box.h / p.height), scene.focus)
  const m = mount(st, p, top.rest, { closer: by, most })
  return (g, t, u) => {
    back(g, t, u)
    const show = () => m.draw(g, ...(m.pan ? past(m.pan, t, by) : [at, far(t, by)] as const))
    if (s.style === 'loud') look.enter(g, u, -0.1, m.outer, show)
    else show()
    top.draw(g, t, u)
  }
}

/** A small sign that says which picture this is. */
function label(st: Stage, text: string, area: Box, right: boolean, last = right): { b: Box; draw: (g: G, on: number) => void } {
  const { s, look, ink } = st
  const f = fit(st.g, look.faces.body, text, { w: area.w - 60, h: 60, most: st.short ? 46 : 42, least: 24, lines: 1 })
  const b = { x: right ? area.x + area.w - f.width - 52 : area.x, y: area.y, w: f.width + 52, h: 66 }
  const [fill, color] = last ? [ink.mark, ink.onMark] : [mix(ink.card, ink.onCard, s.style === 'clean' ? 0.16 : 0), ink.onCard]
  return {
    b,
    draw: (g, on) => {
      if (!text || on <= 0) return
      g.save()
      g.globalAlpha *= s.style === 'pixel' ? 1 : on
      if (s.style === 'pixel') { notched(g, b, DOT, ink.line); notched(g, { x: b.x + 6, y: b.y + 6, w: b.w - 12, h: b.h - 12 }, DOT, fill) }
      else if (s.style !== 'paper') { g.fillStyle = s.style === 'loud' ? '#141418' : fill; round(g, b, { clean: 33, adventure: 4, loud: 6 }[s.style]); g.fill() }
      write(g, f, b.x + 26, b.y + (66 - f.lead) / 2, { color: s.style === 'paper' ? (last ? ink.mark : ink.text) : s.style === 'loud' ? '#ffffff' : color })
      g.restore()
    }
  }
}

function compare(st: Stage, scene: CompareScene): Painter {
  const { s, look, short, ink, i, pictures } = st
  const [a, b] = [pictures(scene.before), pictures(scene.after)]
  const whole = fills(st, scene)
  const top = headed(st, scene.heading, whole)
  const back = whole ? () => {} : look.backdrop(i)
  // The signs are next to the heading where there's room, or else in a row of their own
  const beside = !short && !!scene.heading && top.wide < st.all.w * 0.5
  const signs = (scene.beforeLabel || scene.afterLabel) && !beside ? 78 : 0
  const { rest } = top
  const wide = Math.min(shapeOf(a), shapeOf(b)) > 1.2
  const slim = Math.max(shapeOf(a), shapeOf(b)) < 0.7
  /** One is laid on the other, in the styles with prints and cards. */
  const pile = wide && !short && (s.style === 'paper' || s.style === 'loud')
  // Both at once: in a Short one above the other, or side by side if they're upright. Otherwise the second one replaces the first.
  if (!whole && !pile && (short ? wide || slim : s.style === 'paper' || s.style === 'loud')) {
    const under = short && wide
    const gap = short ? 30 : 60
    const cell = under ? { w: rest.w, h: (rest.h - gap) / 2 } : { w: (rest.w - gap) / 2, h: rest.h }
    const parts = [a, b].map((p, n) => {
      const area = { x: rest.x + (under ? 0 : n * (cell.w + gap)), y: rest.y + (under ? n * (cell.h + gap) : 0), ...cell }
      const up = scene.beforeLabel || scene.afterLabel ? (!short ? 78 : s.style === 'paper' ? 62 : 44) : 0
      const m = mount(st, p, { ...area, y: area.y + up, h: area.h - up }, { lean: look.lean(i) * (n ? 1 : -1), closer: 0.05, fill: under })
      return { m, sign: label(st, n ? scene.afterLabel : scene.beforeLabel, { ...m.outer, y: m.outer.y - up, ...(short && { x: m.outer.x + 20, w: m.outer.w - 40 }) }, !!n) }
    })
    const second = Math.min(scene.seconds * 0.3, short ? 1.2 : 1.8)
    return (g, t, u) => {
      back(g, t, u)
      top.draw(g, t, u)
      for (const [n, { m, sign }] of parts.entries()) look.enter(g, u, n ? second : 0, m.outer, () => { m.draw(g, [0.5, 0.5], 1 + 0.05 * clamp(t / scene.seconds)); sign.draw(g, 1) })
    }
  }
  const area = { ...rest, y: rest.y + signs, h: rest.h - signs }
  const turned = pile ? Math.max(0.012, Math.abs(look.lean(i)) * 0.7) : 0
  const ma = mount(st, a, area, { lean: -turned, closer: pile ? 0.05 : 0 })
  const mb = pile ? mount(st, b, area, { lean: turned, closer: 0.05 }) : null
  const { box, outer } = whole ? { box: { x: 0, y: 0, w: st.w, h: st.h }, outer: st.all } : ma
  const first = whole ? sized(a, Math.max(box.w / a.width, box.h / a.height)) : null
  const text = whole ? over(st, scene, top.draw) : null
  const far = sized(b, Math.max(box.w / b.width, box.h / b.height))
  const above = whole ? rest.y : outer.y - 78 - (outer.w * Math.sin(turned)) / 2
  const row = { ...(outer.w < 700 ? rest : outer), y: above }
  const place = beside ? { ...st.all, y: st.all.y + top.tall / 2 - 33, w: st.all.w * 0.24 } : { ...row, w: row.w / 2 }
  const two = label(st, scene.afterLabel, { ...place, x: beside ? st.all.x + st.all.w - place.w : row.x + row.w / 2 }, true)
  const one = label(st, scene.beforeLabel, beside ? { ...place, x: two.b.x - 20 - place.w } : place, beside, false)
  return (g, t, u) => {
    back(g, t, u)
    if (mb) {
      const at = scene.seconds * 0.42
      const zoom = 1 + 0.05 * clamp(t / scene.seconds)
      look.enter(g, u, 0, outer, () => ma.draw(g, [0.5, 0.5], zoom))
      look.enter(g, t, at, mb.outer, () => mb.draw(g, [0.5, 0.5], zoom))
      top.draw(g, t, u)
      const k = clamp((t - at) / 0.4)
      one.draw(g, clamp(u * 3) * (1 - 0.55 * k))
      return two.draw(g, k)
    }
    let k = ease((t / scene.seconds - 0.22) / 0.4)
    if (s.style === 'pixel') k = Math.round(k * 16) / 16
    if (first) cover(g, first, box, [0.5, 0.5])
    else { top.draw(g, t, u); ma.draw(g, [0.5, 0.5], 1) }
    const slant = s.style === 'adventure' ? box.h * 0.2 : 0
    const x = box.x + box.w - (box.w + slant) * k
    if (k > 0) {
      g.save()
      g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip()
      g.save()
      g.beginPath(); g.moveTo(x + slant, box.y); g.lineTo(box.x + box.w + slant, box.y); g.lineTo(box.x + box.w + slant, box.y + box.h); g.lineTo(x, box.y + box.h); g.clip()
      cover(g, far, box, [0.5, 0.5])
      g.restore()
      if (k < 1) {
        const thick = s.style === 'pixel' ? 12 : 8
        g.fillStyle = s.style === 'clean' ? '#ffffff' : ink.mark
        g.beginPath(); g.moveTo(x + slant - thick / 2, box.y); g.lineTo(x + slant + thick / 2, box.y); g.lineTo(x + thick / 2, box.y + box.h); g.lineTo(x - thick / 2, box.y + box.h); g.fill()
        if (s.style === 'clean') {
          const y = box.y + box.h / 2
          g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill()
          g.fillStyle = '#23212a'
          for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x + d * 20, y); g.lineTo(x + d * 8, y - 11); g.lineTo(x + d * 8, y + 11); g.fill() }
        }
      }
      g.restore()
    }
    text?.(g, t, u)
    one.draw(g, 1 - (whole ? 1 : 0.55) * k)
    two.draw(g, clamp(k * 3))
  }
}

/* ---------- Titles and ends ---------- */

/** Another picture that peeks out from behind the first one. */
function behind(st: Stage, p: OffscreenCanvas, b: Box, left: boolean): (g: G) => void {
  const [dx, dy] = st.short ? [50, -64] : [left ? -60 : 80, -125]
  const m = mount(st, p, { x: b.x + dx * 0.5, y: b.y + dy, w: b.w, h: b.h }, { lean: st.look.lean(st.i) * -1.8 })
  return (g) => m.draw(g, [0.5, 0.5], 1)
}

function words(st: Stage, scene: Scene & { kind: 'title' | 'end' }): Painter {
  const { s, w, h, all, short, look, ink, i, g, pictures } = st
  const end = scene.kind === 'end'
  const { style } = s
  // The end looks back at two of the pictures, not at those the video opened with, in the styles that hang them up
  const last = end && (style === 'clean' || style === 'paper' || style === 'loud') ? st.views.slice(-2) : []
  const p = scene.kind === 'title' && scene.picture ? pictures(scene.picture) : last.at(-1) ?? null
  /** The picture fills everything and the words are on it, or it has a place of its own. */
  const full = !!p && (style === 'pixel' || fills(st, scene))
  const split = !!p && !full
  const centred = style === 'pixel' || style === 'paper' || (style === 'loud' && (!split || short)) || (style === 'adventure' && end)
  const side = split && !short && chance(s.title, 'side', i) > 0.6
  // Loud words lie over the edge of the picture
  const lap = style === 'loud' && !side ? 60 : -60
  const text: Box = !split ? { ...all } : short ? { ...all, h: all.h * 0.46 } : { x: side ? all.x + all.w * 0.54 : all.x, y: all.y, w: all.w * 0.46, h: all.h }
  const m = split
    ? mount(st, p, short ? { x: all.x, y: all.y + text.h + 30, w: all.w, h: all.h - text.h - 30 } : { x: side ? all.x : all.x + text.w - lap, y: all.y + 40, w: all.w - text.w + lap, h: all.h - 80 }, { closer: 0.08, right: !short && !side })
    : null
  const older = m && last.length > 1 ? behind(st, last[0], m.outer, side) : null
  const near = full ? sized(p, Math.max(w / p.width, h / p.height) * 1.06) : null
  /** For pixels: the picture itself in dots, as large as those of the scenery. */
  let dots: OffscreenCanvas | null = null
  if (full && style === 'pixel') {
    const [c, d] = layer(w / DOT, h / DOT)
    d.imageSmoothingEnabled = c.width < p.width
    cover(d, sized(p, Math.min(1, Math.max(c.width / p.width, c.height / p.height))), { x: 0, y: 0, w: c.width, h: c.height }, [0.5, 0.5])
    dots = c
  }
  const dark = full ? shade(w, h, style === 'pixel' ? 0 : 0.3, style === 'pixel' ? 0.4 : 0.88, 0.3) : null
  const back = full ? null : look.backdrop(i)
  const pad = style === 'loud' ? 34 : style === 'pixel' ? 20 : 0

  const big = fit(g, look.faces.big, scene.heading, { w: text.w - pad * 2, h: text.h * (split && short ? 0.6 : 0.52) * (style === 'loud' ? 0.88 : 1), most: { clean: 168, adventure: 210, pixel: 160, paper: 164, loud: 230 }[style] * (split && !short ? 0.9 : 1), least: 44, lines: short || split ? 5 : 3, even: true, whole: true })
  const plate = end || style === 'pixel' || style === 'loud'
  const small = scene.text ? fit(g, look.faces.body, scene.text, { w: Math.min(text.w * (split || short ? 1 : 0.8), 1300) - (plate ? 90 : 0), h: text.h * 0.24, most: short ? 60 : 58, least: 30, lines: 4, even: true }) : null
  const name = s.project ? fit(g, look.faces.body, s.project, { w: text.w * 0.8, h: 70, most: style === 'pixel' ? 50 : 46, least: 28, lines: 1 }) : null
  const [gapName, gapText] = [style === 'loud' ? 40 : 28, { clean: 40, adventure: 44, pixel: 56, paper: 66, loud: 56 }[style]]
  const lead = style === 'loud' ? big.lead + 16 : big.lead
  const heading = lead * big.lines.length
  const height = (name ? name.height + gapName : 0) + heading + (small ? gapText + small.height + (plate ? 44 : 0) : 0)
  const low = style === 'adventure' && full
  const y0 = low ? text.y + text.h - height - (short ? 40 : 10) : text.y + (text.h - height) / 2
  const cx = text.x + text.w / 2
  const strong = full ? '#ffffff' : ink.text
  const soft = full ? '#eeeaf2' : ink.soft
  const mark = full ? clear(s.accent, '#1c1a22', 5) : ink.mark
  const edge: [number, string] | undefined = style === 'pixel' && s.theme === 'light' && !full ? undefined : full || style === 'pixel' ? [style === 'pixel' ? 1 : 12, style === 'pixel' ? '#14121f' : 'rgba(8,7,12,0.55)'] : undefined
  const align = centred ? 'center' as const : 'left' as const
  const x = centred ? cx : text.x
  const spot = (wide: number, y: number, tall: number): Box => ({ x: centred ? cx - wide / 2 : text.x, y, w: wide, h: tall })

  return (g, t, u) => {
    if (dots) {
      g.imageSmoothingEnabled = false
      const n = Math.round(clamp(t / scene.seconds) * 5) * DOT
      cover(g, dots, { x: -n, y: -n * h / w, w: w + n * 2, h: h + n * 2 * h / w }, [0.5, 0.5])
      g.imageSmoothingEnabled = true
    } else if (near) cover(g, near, { x: 0, y: 0, w, h }, [0.5, 0.35], 1 + 0.12 * clamp(t / scene.seconds))
    else back!(g, t, u)
    if (dark) g.drawImage(dark, 0, 0)
    if (m) {
      const show = () => { older?.(g); m.draw(g, m.pan ? along(m.pan, t / scene.seconds, 'center') : [0.5, 0.5], m.pan ? 1 : 1 + 0.08 * clamp(t / scene.seconds)) }
      if (i) look.enter(g, u, 0, m.outer, show)
      else show()
    }
    let y = y0
    if (name) {
      const b = spot(name.width, y, name.height)
      look.enter(g, u, 0, b, () => {
        if (style === 'clean') { g.fillStyle = mark; round(g, { x: b.x, y: b.y + b.h / 2 - 11, w: 22, h: 22 }, 7); g.fill(); write(g, name, b.x + 36, b.y, { color: soft }) }
        else write(g, name, x, b.y, { color: style === 'adventure' ? mark : soft, align, stroke: edge })
      })
      y += name.height + gapName
    }
    const lean = style === 'loud' ? -0.03 : 0
    leaning(g, { x: text.x, y, w: text.w, h: heading }, lean, () => {
      for (const n of big.lines.keys()) {
        const b = spot(big.widths[n], y + n * lead, lead)
        look.enter(g, u, 0.12 + n * (style === 'paper' ? 0.35 : 0.13), b, () => {
          let color = strong
          if (style === 'loud') {
            const last = n === big.lines.length - 1
            g.fillStyle = last && big.lines.length > 1 ? ink.mark : '#141418'
            g.fillRect(b.x - (centred ? 34 : 0), b.y, b.w + 68, lead - 12)
            color = last && big.lines.length > 1 ? ink.onMark : '#ffffff'
            return write(g, big, centred ? cx : b.x + 34, b.y + 2, { color, align, from: n, to: n + 1 })
          }
          if (style === 'adventure' && n && n === big.lines.length - 1) color = mark
          write(g, big, x, b.y, { color, align, from: n, to: n + 1, stroke: edge })
        })
      }
    })
    y += heading
    if (style === 'paper') scribble(g, cx - 130, y + 28, 260, ease((u - 0.9) / 1), mark, 7, s.title)
    if (!small) return
    y += gapText
    if (!plate) {
      const yText = y
      return look.enter(g, u, 0.5, spot(small.width, y, small.height), () => write(g, small, x, yText, { color: soft, align, stroke: edge }))
    }
    // What to do next looks like something to press
    const b = spot(small.width + 90, y, small.height + 44)
    look.enter(g, u, 0.55, b, () => {
      const on = { color: style === 'paper' ? ink.text : ink.onMark, align: 'center' as const }
      const [bx, by] = [b.x + b.w / 2, b.y + 22]
      switch (style) {
        case 'clean': g.fillStyle = mark; round(g, b, Math.min(28, b.h / 2)); g.fill(); break
        case 'adventure': g.fillStyle = mark; g.beginPath(); g.moveTo(b.x + 18, b.y); g.lineTo(b.x + b.w + 18, b.y); g.lineTo(b.x + b.w - 18, b.y + b.h); g.lineTo(b.x - 18, b.y + b.h); g.fill(); break
        case 'pixel': look.frame(g, b, i, true); return write(g, small, bx, by, { color: ink.onCard, align: 'center', letters: (u - 0.55) * Math.max(45, small.letters / (scene.seconds * 0.35)) })
        case 'paper': g.strokeStyle = mark; g.lineWidth = 4; round(g, b, b.h / 2); g.stroke(); break
        case 'loud': return leaning(g, b, 0.015, () => { g.fillStyle = '#141418'; round(g, { ...b, x: b.x + 10, y: b.y + 10 }, 10); g.fill(); g.fillStyle = '#ffffff'; round(g, b, 10); g.fill(); write(g, small, bx, by, { color: '#141418', align: 'center' }) })
      }
      write(g, small, bx, by, on)
    })
  }
}

/* ---------- Lists ---------- */

function points(st: Stage, scene: ListScene): Painter {
  const { s, look, ink, short, i } = st
  const { style } = s
  const top = headed(st, scene.heading)
  const { rest } = top
  const back = look.backdrop(i)
  /** One box around all of them, or a card for each. */
  const boxed = style === 'pixel'
  const cards = style === 'clean' || style === 'loud' || style === 'adventure'
  const padY = style === 'paper' ? 14 : boxed ? 12 : 22
  let size = short ? 72 : 76
  let rows: Fitted[] = []
  let gap = 0
  // One size for all of them
  for (; size >= 26; size -= 2) {
    rows = scene.items.map((x) => fit(st.g, look.faces.body, x, { w: rest.w - size * 1.9 - 60, h: rest.h, most: size, least: size }))
    gap = Math.max(12, size * 0.35)
    const height = rows.reduce((n, r) => n + r.height + padY * 2 + gap, -gap) + (boxed ? 60 : 0)
    // Not more than a few lines each, while there are smaller letters left
    if (height <= rest.h && (size < 44 || rows.every((r) => r.lines.length <= (short ? 3 : 2)))) break
  }
  const used = rows.reduce((n, r) => n + r.height + padY * 2, 0)
  gap = clamp((rest.h - used - (boxed ? 60 : 0)) / Math.max(1, rows.length), Math.min(gap, 12), size * 0.8)
  const height = used + gap * (rows.length - 1)
  const y0 = rest.y + Math.max(boxed ? 30 : 0, (rest.h - height) / 2)
  const wide = Math.min(rest.w, Math.max(...rows.map((r) => r.width)) + size * 1.9 + 60)
  const x0 = short || style === 'clean' || style === 'adventure' ? rest.x : rest.x + (rest.w - wide) / 2
  const full = style === 'clean' || style === 'adventure' ? rest.w : wide
  // All of them are there after half the time.
  const step = Math.min(1.1, (scene.seconds * 0.5) / rows.length)
  const after = (n: number) => 0.3 + n * step
  let y = y0
  const boxes = rows.map((r, n) => {
    const b = { x: style === 'loud' && short ? rest.x : x0, y: Math.round(y), w: style === 'loud' ? Math.min(rest.w, r.width + size * 1.9 + 60) : full, h: r.height + padY * 2 }
    if (style === 'loud' && !short) b.x += (n % 2 ? 1 : -1) * Math.min(30, (rest.w - wide) / 2)
    y += b.h + gap
    return b
  })
  let under: OffscreenCanvas[] = []
  if (style === 'clean') under = boxes.map((b) => { const [c, l] = layer(b.w + 120, b.h + 120); l.translate(60 - b.x, 60 - b.y); l.shadowColor = 'rgba(0,0,0,0.28)'; l.shadowBlur = 26; l.shadowOffsetY = 8; l.fillStyle = ink.card; round(l, b, 18); l.fill(); return c })
  return (g, t, u) => {
    back(g, t, u)
    top.draw(g, t, u)
    if (boxed) look.enter(g, u, 0, rest, () => look.frame(g, { x: x0 - 24, y: y0 - 30, w: wide + 48, h: height + 60 }, i, true))
    for (const [n, r] of rows.entries()) {
      const b = boxes[n]
      const first = b.y + padY + r.lead / 2
      const x = b.x + 34 + size * 1.35
      const sign = () => write(g, r, x, b.y + padY, { color: cards || boxed ? ink.onCard : ink.text })
      if (boxed) {
        if (u < after(n)) continue
        write(g, r, x, b.y + padY, { color: ink.onCard, letters: (u - after(n)) * Math.max(60, r.letters / step) })
        // The hand points at the newest one
        const now = Math.min(rows.length - 1, Math.floor((u - 0.3) / step))
        g.fillStyle = clear(s.accent, ink.card)
        if (n === now) for (let k = 0; k < 4; k++) g.fillRect(b.x + 20 + k * 6 + (Math.floor(t * 2) % 2) * 6, Math.round(first) - 24 + k * 6, 6, 48 - k * 12)
        else g.fillRect(b.x + 28, Math.round(first) - 6, 12, 12)
        continue
      }
      look.enter(g, u, after(n), b, () => {
        switch (style) {
          case 'clean': {
            g.drawImage(under[n], b.x - 60, b.y - 60)
            const d = Math.min(size * 1.15, b.h - 16)
            const c = { x: b.x + 26, y: first - d / 2, w: d, h: d }
            g.fillStyle = ink.mark; round(g, c, d * 0.3); g.fill()
            const f = fit(g, look.faces.head, String(n + 1), { w: d, h: d * 1.3, most: d * 0.58, least: 10 })
            write(g, f, c.x + d / 2, c.y + d / 2 - f.lead / 2, { color: ink.onMark, align: 'center' })
            return sign()
          }
          case 'adventure': {
            g.fillStyle = alpha(ink.card, 0.82); g.fillRect(b.x, b.y, b.w, b.h)
            g.fillStyle = clear(s.accent, ink.card); g.fillRect(b.x, b.y, 8, b.h)
            const [cx, d] = [b.x + 34 + size * 0.5, size * 0.3]
            g.beginPath(); g.moveTo(cx, first - d); g.lineTo(cx + d, first); g.lineTo(cx, first + d); g.lineTo(cx - d, first); g.fill()
            return sign()
          }
          case 'paper': {
            const [cx, d, k] = [b.x + 34 + size * 0.45, size * 0.3, ease((u - after(n) - 0.4) / 0.5)]
            g.strokeStyle = ink.mark; g.lineWidth = Math.max(4, size * 0.09); g.lineCap = g.lineJoin = 'round'
            g.beginPath(); g.moveTo(cx - d, first); g.lineTo(cx - d + d * 0.75 * Math.min(1, k * 3), first + d * 0.75 * Math.min(1, k * 3))
            if (k > 0.33) { const e = (k - 0.33) / 0.67; g.lineTo(cx - d * 0.25 + d * 1.4 * e, first + d * 0.75 - d * 1.7 * e) }
            if (k > 0) g.stroke()
            sign()
            if (n < rows.length - 1) scribble(g, x, b.y + b.h + gap / 2, Math.min(rest.x + rest.w - x, wide - size * 1.35 - 34), ease((u - after(n)) / 1.2), alpha(ink.text, 0.2), 2, n)
            return
          }
          case 'loud': return leaning(g, b, (n % 2 ? 1 : -1) * 0.008, () => {
            g.fillStyle = '#141418'; round(g, { ...b, x: b.x + 10, y: b.y + 10 }, 10); g.fill(); round(g, b, 10); g.fill()
            g.fillStyle = ink.card; round(g, { x: b.x + 6, y: b.y + 6, w: b.w - 12, h: b.h - 12 }, 6); g.fill()
            const f = fit(g, look.faces.head, String(n + 1), { w: 200, h: 200, most: size * 1.1, least: 10 })
            write(g, f, b.x + 34 + size * 0.4, first - f.lead / 2, { color: clear(ink.mark, ink.card), align: 'center' })
            sign()
          })
        }
      })
    }
  }
}

/* ---------- Code ---------- */

function snippet(st: Stage, scene: CodeScene): Painter {
  const { s, look, ink, i, g } = st
  const { style } = s
  const top = headed(st, scene.heading)
  const { rest } = top
  const back = look.backdrop(i)
  const lines = scene.code.split('\n').map((l) => shades(l, scene.language))
  const digits = String(lines.length).length
  const [py, bar] = [30, style === 'clean' ? 46 : 0]
  let size = 46
  let one = 1
  let gutter = 0
  const px = 40
  /** What's on each row: the parts of a line, and which line that is. */
  let rows: { n: number; first: boolean; parts: [string, Shade][] }[] = []
  g.letterSpacing = '0px'
  for (; size >= 16; size -= 1) {
    g.font = `500 ${size}px ${MONO}`
    one = g.measureText('0').width
    gutter = lines.length > 1 ? one * (digits + 1.5) : 0
    const max = Math.floor((rest.w - px * 2 - gutter) / one)
    // Small letters rather than broken lines, but not smaller than people can read.
    const longest = Math.max(...lines.map((l) => l.reduce((n, [x]) => n + [...x].length, 0)))
    if (longest > max && size > (st.short ? 34 : 27)) continue
    rows = lines.flatMap((l, n) => broken(l, max).map((parts, k) => ({ n: n + 1, first: !k, parts })))
    if (rows.length * size * 1.45 + py * 2 + bar <= rest.h) break
  }
  const lead = size * 1.45
  const used = Math.max(...rows.map((r) => r.parts.reduce((n, [x]) => n + [...x].length, 0))) * one + px * 2 + gutter
  const w = clamp(used, rest.w * 0.62, rest.w)
  const h = Math.min(rest.h, rows.length * lead + py * 2 + bar)
  const box = { x: Math.round(rest.x + (rest.w - w) / 2), y: Math.round(rest.y + (rest.h - h) / 2), w: Math.round(w), h: Math.round(h) }
  const room = 100
  const [under, u0] = layer(box.w + room * 2, box.h + room * 2)
  u0.translate(room - box.x, room - box.y)
  look.frame(u0, box, i, style !== 'clean')
  const mark = clear(s.accent, ink.card, 2)
  return (g, t, u) => {
    back(g, t, u)
    top.draw(g, t, u)
    g.drawImage(under, box.x - room, box.y - room)
    const stress = scene.marked ? ease((u - 0.9) / 0.5) : 0
    g.save()
    round(g, box, look.radius); g.clip()
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.letterSpacing = '0px'
    g.font = `500 ${size}px ${MONO}`
    for (const [n, r] of rows.entries()) {
      // Line by line, as if somebody wrote it quickly
      const come = clamp((u - 0.1 - n * Math.min(0.09, (scene.seconds * 0.25) / rows.length)) / 0.25)
      if (!come) break
      const y = box.y + bar + py + n * lead
      const on = !!scene.marked && r.n >= scene.marked[0] && r.n <= scene.marked[1]
      if (on && stress) {
        g.globalAlpha = stress * 0.22
        g.fillStyle = mark
        g.fillRect(box.x + (style === 'loud' || style === 'pixel' ? 12 : 0), y, (box.w - (style === 'loud' || style === 'pixel' ? 24 : 0)) * stress, lead + 0.5)
        g.globalAlpha = stress
        g.fillRect(box.x + (style === 'loud' || style === 'pixel' ? 12 : 0), y, 8, lead + 0.5)
      }
      const base = y + lead * 0.5 + size * 0.34
      g.globalAlpha = (on ? 1 : 1 - stress * 0.45) * come
      if (gutter && r.first) { g.fillStyle = mix(ink.onCard, ink.card, 0.55); g.textAlign = 'right'; g.fillText(String(r.n), box.x + px + one * digits, base); g.textAlign = 'left' }
      let x = box.x + px + gutter
      for (const [text, shade] of r.parts) { g.fillStyle = ink.code[shade]; g.fillText(text, x, base); x += g.measureText(text).width }
    }
    g.restore()
  }
}

/** A line of code in rows of `max` characters; the ones after the first are indented. */
function broken(line: [string, Shade][], max: number): [string, Shade][][] {
  const rows: [string, Shade][][] = [[]]
  let left = max
  for (const [text, shade] of line) for (let rest = [...text]; rest.length;) {
    if (!left) { rows.push([['  ', 'plain']]); left = Math.max(1, max - 2) }
    const part = rest.slice(0, left)
    rows.at(-1)!.push([part.join(''), shade])
    rest = rest.slice(left)
    left -= part.length
  }
  return rows
}

/* ---------- All of it ---------- */

/** Which pictures a scene needs. */
export const picturesIn = (x: Scene): PictureRef[] => (x.kind === 'compare' ? [x.before, x.after] : (x.kind === 'title' || x.kind === 'picture') && x.picture ? [x.picture] : [])

export class Film {
  readonly w: number
  readonly h: number
  readonly frames: number
  /** The first frame of each scene, and where the last one ends. */
  private starts: number[] = [0]
  private look: Look
  private before: [OffscreenCanvas, OffscreenCanvasRenderingContext2D]
  private after: [OffscreenCanvas, OffscreenCanvasRenderingContext2D]
  /** The scene whose last frame is in `before`. */
  private held = -1
  private painters = new Map<number, Painter>()

  /** `glance` has seen some of the pictures: backgrounds and colours come from it. */
  constructor(private s: Storyboard, private pictures: Pictures, private glance = new Glance()) {
    this.w = SIZE[s.shape].w
    this.h = SIZE[s.shape].h
    for (const x of s.scenes) this.starts.push(this.starts.at(-1)! + Math.round(x.seconds * FPS))
    this.frames = this.starts.at(-1)!
    this.look = lookOf(s, glance)
    this.before = layer(this.w, this.h)
    this.after = layer(this.w, this.h)
  }

  /** The scene a frame belongs to. */
  sceneAt(frame: number): number {
    return Math.max(0, this.starts.findLastIndex((n, i) => n <= frame && i < this.s.scenes.length))
  }

  private painter(i: number): Painter {
    let p = this.painters.get(i)
    if (!p) {
      const { s, look, w, h } = this
      const scene = s.scenes[i]
      const st: Stage = { s, w, h, short: s.shape === 'short', look, ink: look.ink(i), i, g: layer(8, 8)[1], pictures: this.pictures, views: this.glance.views, ...areaOf(s, scene) }
      const main = ((): Painter => {
        switch (scene.kind) {
          case 'title': case 'end': return words(st, scene)
          case 'picture': return picture(st, scene)
          case 'compare': return compare(st, scene)
          case 'list': return points(st, scene)
          case 'code': return snippet(st, scene)
        }
      })()
      const caption = captions(st, scene)
      // The very first frame already shows something. In the other scenes nothing comes in before the old one is mostly gone.
      const late = i ? look.turn * 0.4 : look.first
      p = (g, t) => { main(g, t, t - late); caption(g, t, t - late) }
      // Only this scene and the one before are needed at a time.
      for (const k of this.painters.keys()) if (Math.abs(k - i) > 1) this.painters.delete(k)
      this.painters.set(i, p)
    }
    return p
  }

  draw(g: G, frame: number): void {
    const i = this.sceneAt(frame)
    // Everything is prepared at about the size it's drawn at: this looks the same and is much faster.
    for (const c of [g, this.before[1], this.after[1]]) c.imageSmoothingQuality = 'low'
    const t = (frame - this.starts[i]) / FPS
    const k = i ? (t + 0.5 / FPS) / this.look.turn : 1
    if (k >= 1) return this.painter(i)(g, t, t)
    // The one before stands still while the next one comes.
    if (this.held !== i - 1) { this.painter(i - 1)(this.before[1], this.s.scenes[i - 1].seconds, 0); this.held = i - 1 }
    this.painter(i)(this.after[1], t, t)
    this.look.between(g, k, this.before[0], this.after[0], i)
  }
}

/** The thumbnail: big, short words and the picture, in the video's style. */
export function drawThumbnail(s: Storyboard, pictures: Pictures, glance = new Glance()): OffscreenCanvas {
  const [w, h] = [1280, 720]
  const [c, g] = layer(w, h)
  const { picture: ref, text } = s.thumbnail
  const { style } = s
  const look = lookOf({ ...s, shape: 'wide' }, glance)
  const ink = look.ink(0)
  const p = ref ? pictures(ref) : null
  const back = () => { const [full, f] = layer(1920, 1080); look.backdrop(0)(f, 0, 9); g.drawImage(full, 0, 0, w, h) }
  const fill = (b: Box, at: [number, number] = [0.5, 0.5]) => cover(g, sized(p!, Math.max(b.w / p!.width, b.h / p!.height)), b, at)
  const face = look.faces.big
  const color = style === 'loud' ? '#ffffff' : ink.text
  if (p && !text) { fill({ x: 0, y: 0, w, h }); return c }
  if (!p) {
    back()
    const f = fit(g, face, text || s.title, { w: 1120, h: 560, most: 260, least: 60, lines: 4, even: true, whole: true })
    slabs(g, f, w / 2, (h - f.height) / 2, true)
    return c
  }
  /** Lines of text, in loud videos on bars and leaning. */
  function slabs(g: G, f: Fitted, x: number, y: number, centred: boolean, on = color, stroke?: [number, string]) {
    if (style !== 'loud') return write(g, f, x, y, { color: on, align: centred ? 'center' : 'left', stroke })
    leaning(g, { x: centred ? x - 500 : x, y, w: 1000, h: f.height }, -0.035, () => {
      for (const n of f.lines.keys()) {
        const last = n === f.lines.length - 1
        const left = centred ? x - f.widths[n] / 2 : x
        const fill = last && (p || n) ? s.accent : '#141418'
        g.fillStyle = fill
        g.fillRect(left - 26, y + n * f.lead + 3, f.widths[n] + 52, f.lead + 1)
        write(g, f, left, y + n * f.lead, { color: inkOn(fill), from: n, to: n + 1 })
      }
    })
  }
  switch (style) {
    case 'clean': case 'paper': {
      back()
      // The words on the left, the picture runs off the right edge
      const print = style === 'paper'
      const f = fit(g, face, text, { w: 520, h: 520, most: print ? 128 : 136, least: 52, lines: 5, whole: true })
      const [top, side, bottom] = look.edge
      const b = print ? { x: 640, y: 96, w: 700, h: 500 } : { x: 630, y: 130, w: 780, h: 530 }
      leaning(g, b, print ? 0.045 : 0, () => {
        look.frame(g, { x: b.x - side, y: b.y - top, w: b.w + side * 2, h: b.h + top + bottom }, 0, false)
        g.save(); round(g, b, print ? 2 : 6); g.clip(); fill(b, [0.35, 0.5]); g.restore()
      })
      const y = (h - f.height) / 2
      write(g, f, 60, y, { color })
      if (print) scribble(g, 60, y + f.height + 26, Math.min(360, f.width), 1, ink.mark, 9, s.title)
      else { g.fillStyle = ink.mark; round(g, { x: 62, y: y - 44, w: 110, h: 16 }, 8); g.fill() }
      return c
    }
    case 'adventure': {
      fill({ x: 0, y: 0, w, h })
      g.drawImage(shade(w, h, 0.3, 0.92, 0), 0, 0)
      const f = fit(g, face, text, { w: 1060, h: 400, most: 230, least: 64, lines: 3, whole: true })
      const y = h - 44 - f.height
      const n = f.lines.length
      const hot = clear(s.accent, '#1c1a22', 5.5)
      write(g, f, 56, y, { color: n > 1 ? '#ffffff' : hot, stroke: [16, 'rgba(8,7,12,0.7)'], to: Math.max(1, n - 1) })
      if (n > 1) write(g, f, 56, y + (n - 1) * f.lead, { color: hot, stroke: [16, 'rgba(8,7,12,0.7)'], from: n - 1 })
      g.fillStyle = hot
      g.beginPath(); g.moveTo(0, 0); g.lineTo(150, 0); g.lineTo(0, 150); g.fill()
      return c
    }
    case 'pixel': {
      g.fillStyle = ink.line; g.fillRect(0, 0, w, h)
      const f = fit(g, face, text, { w: 1080, h: 290, most: 160, least: 50, lines: 3, even: true, whole: true })
      const b = { x: 20, y: h - f.height - 90, w: w - 40, h: f.height + 70 }
      fill({ x: 20, y: 20, w: w - 40, h: b.y - 32 }, [0.5, 0.35])
      g.fillStyle = ink.card; g.fillRect(b.x, b.y, b.w, b.h)
      for (const [x, y] of [[0, 0], [w - 40, 0], [0, h - 40], [w - 40, h - 40]]) { g.fillStyle = s.accent; g.fillRect(x, y, 40, 40) }
      // Left of the corner where the length of the video is written
      write(g, f, 76, b.y + 34, { color: ink.onCard })
      return c
    }
    case 'loud': {
      const e = 22
      g.fillStyle = s.accent; g.fillRect(0, 0, w, h)
      fill({ x: e, y: e, w: w - e * 2, h: h - e * 2 })
      const f = fit(g, face, text, { w: 1000, h: 460, most: 250, least: 64, lines: 3, whole: true })
      slabs(g, f, 84, h - 84 - f.height, false)
      return c
    }
  }
}
