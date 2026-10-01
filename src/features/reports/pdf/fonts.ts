import { Font } from '@react-pdf/renderer'

/**
 * Report text uses Noto Sans, falling back per character to Noto Sans Math, which has the
 * ≤, ≥ and → that Noto Sans lacks (docs/SPEC.md §10; checked by fonts.test.ts).
 */
export const FONT_FAMILY = ['Noto Sans', 'Noto Sans Math']

/** Every non-ASCII character the reports print. */
export const REPORT_SYMBOLS = '°≤≥–±→×−·'

export const FONT_FILES = {
  regular: 'NotoSans-Regular.ttf',
  bold: 'NotoSans-Bold.ttf',
  math: 'NotoSansMath-Regular.ttf',
} as const

/**
 * Words this long can outgrow a table column ("hyperextension" in a direction or reference
 * cell), so they may break with a hyphen at a line end. Shorter ones never do, which keeps
 * values, units and nearly every measurement name whole.
 */
export const LONG_WORD = 13

/**
 * react-pdf's hyphenation hook: it passes its own English hyphenator as the second argument,
 * although its types only declare the word.
 */
export function hyphenateLongWords(word: string, builtin?: (word: string) => string[]): string[] {
  return builtin && word.length >= LONG_WORD ? builtin(word) : [word]
}

let registeredFrom: string | null = null

/**
 * Registers the self-hosted fonts before rendering. `base` is where the TTF files are: a URL path
 * in the browser (/fonts), a folder in Node tests.
 */
export function registerFonts(base: string): void {
  if (registeredFrom === base) return
  Font.register({
    family: 'Noto Sans',
    fonts: [
      { src: `${base}/${FONT_FILES.regular}`, fontWeight: 400 },
      { src: `${base}/${FONT_FILES.bold}`, fontWeight: 700 },
    ],
  })
  // One weight only: bold symbols use it too.
  Font.register({
    family: 'Noto Sans Math',
    fonts: [
      { src: `${base}/${FONT_FILES.math}`, fontWeight: 400 },
      { src: `${base}/${FONT_FILES.math}`, fontWeight: 700 },
    ],
  })
  Font.registerHyphenationCallback(hyphenateLongWords)
  registeredFrom = base
}
