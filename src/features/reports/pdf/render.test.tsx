import path from 'node:path'
import { renderToBuffer } from '@react-pdf/renderer'
import { extractText, getDocumentProxy } from 'unpdf'
import { describe, expect, it } from 'vitest'
import type { Assessment, AssessmentView } from '@/data'
import { compareRows } from '@/features/compare/compare-model'
import { buildReport, clinicFor, patientFor } from '../report-model'
import { AssessmentReport } from './AssessmentReport'
import { DISCLAIMER } from './constants'
import { CompareReport } from './CompareReport'
import { registerFonts } from './fonts'

// Renders real PDFs in Node with the self-hosted fonts, then reads their text back (unpdf).

registerFonts(path.resolve('public/fonts'))

// A 1 × 1 white JPEG.
const JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k='

const assessment = (id: string, date: string, cva: number): Assessment => ({
  id,
  patientId: 'p',
  protocol: 'standing',
  status: 'finalized',
  assessedAt: date,
  observations: `Forward head posture (right side view): CVA ${cva}° (reference ≥ 50°).`,
  notes: 'Chin tucks twice a day.',
  algorithmVersion: 'posture-2026.10',
  results: {
    cva_r: {
      value: cva,
      status: cva < 48 ? 'abnormal' : 'normal',
      range: { normalMin: 50, borderlineMin: 48, sex: 'any', origin: 'default' },
    },
    head_tilt: {
      value: 2.9,
      status: 'borderline',
      range: { normalMax: 2, borderlineMax: 4, sex: 'any', origin: 'default' },
    },
    plumb_sag_tragus_r: { value: 4.2, status: 'unrated', range: null },
  },
  createdAt: '',
  updatedAt: '',
  finalizedAt: `${date}T10:00:00Z`,
})

const views: AssessmentView[] = ['anterior', 'lateral_right'].map((id) => ({
  id,
  assessmentId: 'a',
  view: id as AssessmentView['view'],
  imageId: `img-${id}`,
  width: 1000,
  height: 2000,
  landmarks: [],
  calibration: { rollCorrectionDeg: 0 },
  completed: true,
}))

/** The text of each page, with runs of whitespace collapsed. */
async function pageTexts(pdf: Buffer): Promise<string[]> {
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), {
    mergePages: false,
  })
  return text.map((page) => page.replace(/\s+/g, ' '))
}

/** docs/SPEC.md §10: the footer on every page. */
function expectFooters(pages: readonly string[]) {
  pages.forEach((page, index) => {
    expect(page).toContain(DISCLAIMER)
    expect(page).toContain('posture-2026.10')
    expect(page).toContain(`Page ${index + 1} of ${pages.length}`)
  })
}

describe('PDF reports', () => {
  it('renders the assessment report', async () => {
    const model = buildReport({
      assessment: assessment('a', '2026-09-15', 44),
      patient: null,
      clinic: { clinicName: 'Spine Care', reportFooter: 'Spine Care, MG Road, Pune' },
      views,
      images: { anterior: JPEG, lateral_right: JPEG },
    })
    const pdf = await renderToBuffer(<AssessmentReport model={model} />)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    const pages = await pageTexts(pdf)
    // Report pages plus the appendix page.
    expect(pages.length).toBeGreaterThanOrEqual(2)
    expectFooters(pages)
    const all = pages.join(' ')
    expect(pages[0]).toContain('Spine Care')
    expect(pages[0]).toContain('Standing posture assessment')
    // ≥ comes from the symbol font: it must survive as text, not as a missing glyph.
    expect(all).toContain('≥ 50°')
    expect(all).toContain('Spine Care, MG Road, Pune')
    expect(pages.at(-1)).toContain('Appendix: measurements')
  })

  it('renders the comparison report', async () => {
    const before = assessment('a1', '2026-06-01', 44)
    const after = assessment('a2', '2026-09-15', 52)
    const pdf = await renderToBuffer(
      <CompareReport
        model={{
          title: 'Standing posture comparison',
          clinic: clinicFor(null),
          patient: patientFor(null, after),
          before: { date: '01 Jun 2026' },
          after: { date: '15 Sep 2026' },
          views: [{ id: 'lateral_right', label: 'Right side', before: JPEG, after: JPEG }],
          rows: compareRows(before, after),
          algorithmVersion: 'posture-2026.10',
        }}
      />,
    )
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    const pages = await pageTexts(pdf)
    expectFooters(pages)
    // Patient-block labels print in capitals.
    expect(pages[0]).toContain('BEFORE → AFTER 01 Jun 2026 → 15 Sep 2026')
    expect(pages.join(' ')).toContain('Improved')
  })
})
