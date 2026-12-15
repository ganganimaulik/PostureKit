import {
  computeMeasurement,
  formatValue,
  getView,
  viewMeasurements,
  type Landmark,
  type RawPose,
  type ViewId,
  type ViewInput,
} from '@/core'
import { CAPTURE_CHECK, checkCapture, postprocessPose } from '@/pose'
import { standingPreview, type MarkerReader, type PreviewRow } from './standing-preview'

export const blocksPreview = ({ code }: { code: string }) =>
  ['no-ai', 'no-person', 'multiple-people', 'wrong-view', 'not-side-on'].includes(code)

function detected(input: ViewInput) {
  // Omit template and geometric estimates, including when detection failed.
  return input.landmarks.filter(
    (p) =>
      p.source === 'ai' &&
      (p.confidence ?? 0) >= CAPTURE_CHECK.minVisibility &&
      p.x >= 0 &&
      p.x <= input.width &&
      p.y >= 0 &&
      p.y <= input.height,
  )
}

export function previewMeasurements(input: ViewInput, estimates: Landmark[] = []): PreviewRow[] {
  const landmarks = [...detected(input), ...estimates]
  const estimatedIds = new Set(estimates.map((p) => p.id))
  return viewMeasurements(input.view).flatMap(({ def, side }) => {
    const result = computeMeasurement(def, side, { ...input, landmarks })
    return result.value === null
      ? []
      : [
          {
            key: result.key,
            estimated: Object.values(def.source(side).landmarks).some((id) => estimatedIds.has(id)),
            label: side ? `${def.label} (${side})` : def.label,
            value: formatValue(def, result.value),
          },
        ]
  })
}

export function liveResults(
  view: ViewId,
  poses: RawPose[],
  { width, height }: { width: number; height: number },
  readMarkers?: MarkerReader,
) {
  const result = postprocessPose(view, poses, { width, height })
  const warnings = checkCapture(view, result, { width, height })
  const blocked = warnings.find(blocksPreview)
  const warning = blocked ?? warnings[0]
  const hint =
    warning?.code === 'no-person'
      ? 'Move into frame'
      : warning?.code === 'multiple-people'
        ? 'Keep only the patient in frame'
        : warning?.code === 'low-visibility'
          ? 'Some landmarks are hard to see'
          : warning?.message
  const input = {
    view,
    width,
    height,
    landmarks: result.landmarks,
    calibration: result.calibration,
  }
  const definition = getView(view)
  const standing =
    !blocked && result.pose && definition.protocol === 'standing' && definition.kind !== 'feet'
      ? standingPreview({ ...input, landmarks: detected(input) }, result.pose, readMarkers)
      : null
  const measurements = blocked ? [] : previewMeasurements(input, standing?.estimates)
  if (standing) {
    for (const row of measurements) {
      if (row.key.startsWith('cva_')) row.label = 'Forward head · CVA'
      if (row.key.startsWith('shoulder_angle_')) row.label = 'Rounded shoulders · shoulder angle'
    }
    measurements.push(...standing.extra)
  }
  return {
    width,
    height,
    hint,
    measurements,
    points: result.personCount === 1 ? result.pose?.keypoints : undefined,
    plumbX: standing?.plumbX,
    markers: standing?.markers,
  }
}
