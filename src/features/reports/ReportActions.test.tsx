import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Report } from '@/data'
import { ReportActions, ReportPreview } from './ReportActions'

const report: Report = {
  id: 'r1',
  assessmentId: 'a1',
  pdf: new Blob(['%PDF-1.7'], { type: 'application/pdf' }),
  createdAt: '2026-10-01T10:00:00.000Z',
}

beforeEach(() => {
  // jsdom has no object URLs.
  URL.createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:report')
  URL.revokeObjectURL = vi.fn<(url: string) => void>()
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'pdfViewerEnabled')
})

describe('ReportPreview', () => {
  it('shows the stored PDF in a frame', () => {
    render(<ReportPreview report={report} title="Report preview" />)
    expect(screen.getByTitle('Report preview')).toHaveAttribute('src', 'blob:report')
  })

  it('points to the buttons where the browser has no PDF viewer', () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', { value: false, configurable: true })
    render(<ReportPreview report={report} title="Report preview" />)
    expect(screen.queryByTitle('Report preview')).toBeNull()
    expect(screen.getByText(/can't show PDFs inside the page/)).toBeInTheDocument()
  })
})

describe('ReportActions', () => {
  it('downloads the stored file under the report’s name', () => {
    render(
      <ReportActions
        report={report}
        fileName="posturekit-P-0001-2026-10-01.pdf"
        title="Posture report"
        busy={false}
        onRegenerate={() => {}}
      />,
    )
    const link = screen.getByRole('link', { name: 'Download PDF' })
    expect(link).toHaveAttribute('href', 'blob:report')
    expect(link).toHaveAttribute('download', 'posturekit-P-0001-2026-10-01.pdf')
    // jsdom can't share files.
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull()
  })
})
