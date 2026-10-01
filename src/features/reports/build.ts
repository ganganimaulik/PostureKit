// Gathering what a report needs in the browser: annotated photos, the clinic logo, then the PDF
// from the lazily loaded react-pdf module.

import type { ViewId } from '@/core'
import { imagesRepo, type Assessment, type AssessmentView, type Settings } from '@/data'
import { annotateView, blobToDataUrl, type PhotoView } from './annotate'

const hasPhoto = (view: AssessmentView): view is PhotoView =>
  !!view.imageId && !!view.width && !!view.height && !view.excludedReason

/** Annotated photos of the assessment's measured views, as data URLs. */
export async function annotatedImages(
  assessment: Assessment,
  views: readonly AssessmentView[],
): Promise<Partial<Record<ViewId, string>>> {
  const images: Partial<Record<ViewId, string>> = {}
  for (const view of views.filter(hasPhoto)) {
    const stored = view.imageId ? await imagesRepo.get(view.imageId) : undefined
    if (stored) images[view.view] = await annotateView(view, stored.blob, assessment.results ?? {})
  }
  return images
}

export const logoDataUrl = (settings: Settings | null | undefined) =>
  settings?.logo ? blobToDataUrl(settings.logo) : Promise.resolve(undefined)

/** "posturekit-P-0007-2026-09-15.pdf" */
export const reportFileName = (code: string | undefined, ...dates: string[]) =>
  `posturekit-${(code ?? 'patient').replace(/[^\w-]+/g, '-')}-${dates.join('-to-')}.pdf`
