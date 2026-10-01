import path from 'node:path'
import * as fontkit from 'fontkit'
import { describe, expect, it } from 'vitest'
import { DEFAULT_RANGES, MEASUREMENTS, REGIONS, VIEWS } from '@/core'
import { DISCLAIMER } from './constants'
import { FONT_FILES, hyphenateLongWords, REPORT_SYMBOLS } from './fonts'

// docs/SPEC.md §10: the embedded fonts must cover every character the reports print.

const open = (file: string) => {
  const font = fontkit.openSync(path.resolve('public/fonts', file))
  if (!('hasGlyphForCodePoint' in font)) throw new Error(`${file} is a font collection`)
  return font
}

const regular = open(FONT_FILES.regular)
const bold = open(FONT_FILES.bold)
const math = open(FONT_FILES.math)

/** Characters no font in the fallback chain can draw. */
function missing(text: string, chain: readonly fontkit.Font[]): string[] {
  return [...new Set(text)].filter(
    (ch) => /\S/.test(ch) && !chain.some((font) => font.hasGlyphForCodePoint(ch.codePointAt(0)!)),
  )
}

const everything = [
  REPORT_SYMBOLS,
  DISCLAIMER,
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~',
  ...MEASUREMENTS.flatMap((m) => [
    m.label,
    m.definition,
    m.direction?.positive ?? '',
    m.direction?.negative ?? '',
    m.direction?.zero ?? '',
  ]),
  ...DEFAULT_RANGES.map((r) => r.sourceNote),
  ...REGIONS.map((r) => r.label),
  ...Object.values(VIEWS).flatMap((v) => [v.label, v.phrase, ...v.landmarks.map((l) => l.label)]),
].join('')

describe('report fonts', () => {
  it('Noto Sans alone lacks ≤, ≥ and →, so the fallback font is needed', () => {
    expect(missing('≤≥→', [regular])).toEqual(['≤', '≥', '→'])
    expect(missing('≤≥→', [math])).toEqual([])
  })

  it('cover every character the reports use, in regular and bold', () => {
    expect(missing(everything, [regular, math])).toEqual([])
    expect(missing(everything, [bold, math])).toEqual([])
  })
})

describe('hyphenateLongWords', () => {
  const builtin = (word: string) => [word.slice(0, 5), word.slice(5)]

  it('lets only long words break, with react-pdf’s own hyphenator', () => {
    expect(hyphenateLongWords('hyperextension', builtin)).toEqual(['hyper', 'extension'])
    expect(hyphenateLongWords('protracted', builtin)).toEqual(['protracted'])
    expect(hyphenateLongWords('12–18°', builtin)).toEqual(['12–18°'])
  })

  it('keeps the word whole without a hyphenator', () => {
    expect(hyphenateLongWords('hyperextension')).toEqual(['hyperextension'])
  })
})
