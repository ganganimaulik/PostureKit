import {
  computeMeasurement,
  formatValue,
  viewMeasurements,
  type RawPose,
  type ViewId,
  type ViewInput,
} from '@/core'
import { CAPTURE_CHECK, checkCapture, postprocessPose } from '@/pose'

export const blocksPreview = ({ code }: { code: string }) =>
  ['no-ai', 'no-person', 'multiple-people', 'wrong-view', 'not-side-on'].includes(code)

export function previewMeasurements(input: ViewInput) {
  // Omit template and geometric estimates, including when detection failed.
  const landmarks = input.landmarks.filter(
    (p) =>
      p.source === 'ai' &&
      (p.confidence ?? 0) >= CAPTURE_CHECK.minVisibility &&
      p.x >= 0 &&
      p.x <= input.width &&
      p.y >= 0 &&
      p.y <= input.height,
  )
  return viewMeasurements(input.view).flatMap(({ def, side }) => {
    const result = computeMeasurement(def, side, { ...input, landmarks })
    return result.value === null
      ? []
      : [
          {
            key: result.key,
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
  return {
    width,
    height,
    hint,
    points: result.personCount === 1 ? result.pose?.keypoints : undefined,
    measurements: blocked
      ? []
      : previewMeasurements({
          view,
          width,
          height,
          landmarks: result.landmarks,
          calibration: result.calibration,
        }),
  }
}
