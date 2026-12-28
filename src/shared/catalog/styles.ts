// The catalogue's styles: what a family is made of and how it is finished.
// No two styles share the same edge and ornament, so any two differ in shape too, not only in colour.
// Saves keep these ids. Never rename or remove one; new ones go at the end.
import type { Edge, Legs, Ornament, Pattern, Style } from './types.ts'

const style = (
  id: string, name: string, factor: number, colors: string,
  legs: Legs, edge: Edge, pattern: Pattern, ornament: Ornament, note?: string
): Style => {
  const [main, second, trim, accent] = colors.split(' ')
  return { id, name, factor, ...(note && { note }), materials: { main, second, trim, accent }, details: { legs, edge, pattern, ornament } }
}

export const STYLES: Style[] = [
  // Colours: main, second, trim, accent. The factor is a promise about price only: no style gives more.
  style('pallet', 'Pallet', 0.6, '#c49a62 #e0c896 #8a6238 #d9763a', 'block', 'square', 'grain', 'bolts', 'It was holding up bricks last week.'),
  style('rustic', 'Rustic', 0.8, '#8f5e38 #b98a56 #5c3a22 #7d9a4e', 'block', 'round', 'grain', 'carving', 'Every knot has a story.'),
  style('minimal', 'Minimal', 0.9, '#eceae4 #d2d3d0 #3c3f46 #8fa3b0', 'sled', 'square', 'plain', 'none', 'Everything it needs, and then nothing.'),
  style('nordic', 'Nordic', 1, '#dcb98a #e9e4d8 #b98f5e #7fa6a0', 'tapered', 'round', 'plain', 'none', 'Light wood and long evenings.'),
  style('farmhouse', 'Farmhouse', 1, '#f0e8d6 #a8794a #7c8f7a #c25a4a', 'turned', 'square', 'panels', 'heart', 'Smells faintly of bread.'),
  style('wicker', 'Wicker', 1, '#d2a766 #f2e6cc #9a6f3c #5f9a86', 'straight', 'band', 'weave', 'stitch', 'Woven by hand. It creaks a little.'),
  style('retro', 'Seventies', 1.1, '#d9822b #f0d9a8 #7a4526 #6f8f3a', 'tapered', 'round', 'dots', 'stitch', 'Orange was a decision back then.'),
  style('bamboo', 'Bamboo', 1.1, '#c9b45e #f4eccb #8d7a34 #4f9a5a', 'straight', 'band', 'stripes', 'leaf', 'Grew a metre while you read this.'),
  style('pixel', 'Pixel', 1.2, '#5a6fd6 #9fd3f0 #2c2f5a #ffd23f', 'block', 'square', 'check', 'star', 'Sharp corners, all of them.'),
  style('industrial', 'Industrial', 1.2, '#5d636b #a9713f #34383e #d9a13a', 'straight', 'band', 'panels', 'bolts', 'Built for a factory, kept for the looks.'),
  style('nautical', 'Nautical', 1.2, '#2f5279 #f3efe2 #b58a4a #d2483f', 'straight', 'band', 'stripes', 'star', 'Stays level in any weather.'),
  style('mosaic', 'Mosaic', 1.3, '#2f7f96 #f2e3c2 #b8683c #f0b63c', 'turned', 'bevel', 'diamonds', 'inlay', 'A thousand small pieces, all in place.'),
  style('candy', 'Candy', 1.3, '#f29bbd #fff1f4 #7fcfc4 #e8506e', 'turned', 'round', 'stripes', 'heart', 'Please don’t lick it.'),
  style('midcentury', 'Mid-century', 1.4, '#a3653a #3f7f7c #5e3820 #e3a83a', 'tapered', 'bevel', 'grain', 'none', 'Looks new. Has looked new for seventy years.'),
  style('zen', 'Zen', 1.5, '#5b4234 #f1ead8 #2d2623 #a9483a', 'sled', 'square', 'panels', 'leaf', 'Mostly made of quiet.'),
  style('diner', 'Diner', 1.5, '#d8433f #f7f3ea #b9c2ca #54b7b0', 'hairpin', 'band', 'check', 'none', 'Chrome, and a refill.'),
  style('toadstool', 'Toadstool', 1.6, '#cf3f3a #f6ecd6 #8a6a48 #7fb45a', 'block', 'round', 'dots', 'leaf', 'It wasn’t there before the rain.'),
  style('cyber', 'Cyber', 1.8, '#23263a #3d4468 #11131f #2fe6d6', 'hairpin', 'bevel', 'stripes', 'glow', 'Hums when nobody is near.'),
  style('victorian', 'Victorian', 1.9, '#6b2f3a #c98f86 #4a2a1e #d8b25a', 'turned', 'round', 'tufted', 'studs', 'Sit up straight, please.'),
  style('gothic', 'Gothic', 1.9, '#34303c #6a3f78 #1d1a22 #b9a6d0', 'turned', 'bevel', 'panels', 'carving', 'Best seen by candlelight.'),
  style('castle', 'Castle', 2, '#8d8f94 #8f3a34 #55575e #d6b04a', 'block', 'square', 'bricks', 'studs', 'Withstood two sieges and a move.'),
  style('steampunk', 'Steampunk', 2.2, '#a8683a #5b3a28 #d0a04a #6fb0a0', 'straight', 'bevel', 'panels', 'bolts', 'Nobody dares to turn that valve.'),
  style('deco', 'Art deco', 2.5, '#1f4a4c #efe3c8 #d3a94c #e0694d', 'tapered', 'band', 'diamonds', 'inlay', 'Dressed for a premiere.'),
  style('space', 'Space-age', 3, '#f4f5f8 #f0803c #aab4c4 #58c7f0', 'none', 'round', 'plain', 'glow', 'The future, as promised.'),
  style('royal', 'Royal', 5, '#7a2036 #f3ead8 #e0b23c #3f62b8', 'turned', 'band', 'marble', 'carving', 'Somebody has to dust all that gold.')
]

export const STYLE: Record<string, Style> = Object.fromEntries(STYLES.map((s) => [s.id, s]))
