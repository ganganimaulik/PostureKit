// Loaded on demand: react-pdf only downloads when a report is made (docs/SPEC.md §11).

import { pdf } from '@react-pdf/renderer'
import type { ReportModel } from '../report-model'
import { AssessmentReport } from './AssessmentReport'
import { CompareReport, type CompareReportModel } from './CompareReport'
import { registerFonts } from './fonts'

const FONTS = `${import.meta.env.BASE_URL}fonts`

export async function renderAssessmentPdf(model: ReportModel): Promise<Blob> {
  registerFonts(FONTS)
  return pdf(<AssessmentReport model={model} />).toBlob()
}

export async function renderComparePdf(model: CompareReportModel): Promise<Blob> {
  registerFonts(FONTS)
  return pdf(<CompareReport model={model} />).toBlob()
}
