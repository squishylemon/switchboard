/** Scripts whose letters join, or take another shape, by U+200C and U+200D. */
export const JOINS = /* @__PURE__ */ (() => ['Arabic', 'Syriac', 'Mandaic', 'Nko', 'Mongolian', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala', 'Khmer', 'Myanmar', 'Tibetan', 'Balinese', 'Javanese'].map((s) => `\\p{Script=${s}}`).join(''))()

/** Characters nobody can see, or that turn the text around them. A joiner between two emoji, or after a letter that joins, is fine. */
export const UNSEEN = /* @__PURE__ */ (() => new RegExp([
  `(?<![${JOINS}]\\p{M}*)\\u200c`,
  `(?<![${JOINS}]\\p{M}*)\\u200d(?!(?<=[\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\ufe0f]\\u200d)\\p{Extended_Pictographic})`,
  // Text or colour, for something that isn't an emoji. Digits, # and * only are with the frame of a key around them.
  '(?<!\\p{Extended_Pictographic})\\ufe0e',
  '(?<!\\p{Extended_Pictographic})\\ufe0f(?!(?<=[\\d#*]\\ufe0f)\\u20e3)',
  String.raw`[\0-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u00AD\u034F\u061C\u070F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0D\uFEFF\uFFA0\uFFF0-\uFFFB\uD800-\uDFFF\u{13430}-\u{1343F}\u{1BCA0}-\u{1BCA3}\u{1D173}-\u{1D17A}\u{E0000}-\u{E0FFF}]|\r(?!\n)`
].join('|'), 'gu'))()
