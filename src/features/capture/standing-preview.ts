import {
  angleFromVertical,
  directionOf,
  ESTIMATORS,
  getView,
  resultKey,
  keypointIndex,
  levelFrame,
  plumbBaseX,
  round1,
  signedAngle,
  sub,
  viewMeasurements,
  type Landmark,
  type PairedKeypoint,
  type Point,
  type RawPose,
  type Side,
  type ViewInput,
} from '@/core'
import { CAPTURE_CHECK } from '@/pose'

export interface PreviewRow {
  key: string
  label: string
  value: string
  estimated: boolean
}

export type MarkerReader = (hip: Point, shoulder: Point) => Point[]

export function standingPreview(input: ViewInput, pose: RawPose, readMarkers?: MarkerReader) {
  const { view, width, height, calibration } = input
  const definition = getView(view)
  const near = definition.nearSide
  const facing = calibration.anteriorSign ?? definition.defaultAnteriorSign ?? 1
  const frame = levelFrame(input, 0)
  const visible = (p: Point) => p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height
  const point = (key: PairedKeypoint, side: Side) => {
    const p = pose.keypoints[keypointIndex(key, side)]
    return p && p.visibility >= CAPTURE_CHECK.minVisibility && visible(p) ? p : null
  }
  const estimates: Landmark[] = []
  const add = (id: string, p: Point) => {
    if (visible(p)) estimates.push({ ...p, id, source: 'estimated', confirmed: false })
  }
  // Recompute with visible inputs only. Stored estimates can include fallback template points.
  for (const { id, init, side } of definition.landmarks) {
    if (init.kind !== 'estimated') continue
    const p = ESTIMATORS[init.estimator]({
      side: side ?? near ?? 'R',
      anteriorSign: facing,
      kp: (key, s) => {
        const raw = point(key, s)
        return raw ? frame.toLevel(raw) : null
      },
    })
    if (p) add(id, frame.fromLevel(p))
  }
  const extra: PreviewRow[] = []
  function angle(key: string, label: string, value: number, positive: string, negative: string) {
    if (!Number.isFinite(value)) return
    const v = round1(value)
    extra.push({
      key,
      label,
      estimated: true,
      value: Math.abs(v).toFixed(1) + '°' + (v === 0 ? '' : ' – ' + (v > 0 ? positive : negative)),
    })
  }
  let markers: Point[] = []
  if (near) {
    const hip = point('hip', near),
      shoulder = point('shoulder', near),
      ankle = point('ankle', near)
    if (shoulder && ankle && shoulder.y < ankle.y)
      angle(
        'body_lean',
        'Body lean · ankle to shoulder',
        angleFromVertical(frame.toLevel(ankle), frame.toLevel(shoulder)) * facing,
        'forward',
        'backward',
      )
    if (hip && shoulder && readMarkers) {
      markers = readMarkers(hip, shoulder)
      const [left, right] = markers
      if (left && right && markers.length === 2) {
        add('ASIS_S', facing === 1 ? right : left)
        add('PSIS_S', facing === 1 ? left : right)
      }
    }
  } else {
    // Image y increases downward. In front, the patient's right is image-left.
    // Report the direction of the 2D bend only, with no clinical thresholds.
    for (const side of ['R', 'L'] as const) {
      const hip = point('hip', side),
        knee = point('knee', side),
        ankle = point('ankle', side),
        heel = point('heel', side)
      if (!knee || !ankle || knee.y >= ankle.y) continue
      const sign = side === 'R' ? 1 : -1
      if (view === 'anterior' && hip && hip.y < knee.y)
        angle(
          'knee_alignment_' + side,
          'Knee alignment · 2D (' + side + ')',
          sign * signedAngle(sub(knee, hip), sub(ankle, knee)),
          'valgus',
          'varus',
        )
      if (view === 'posterior' && heel && ankle.y < heel.y)
        angle(
          'ankle_alignment_' + side,
          'Ankle · shin to heel (' + side + ')',
          -sign * signedAngle(sub(ankle, knee), sub(heel, ankle)),
          'outward',
          'inward',
        )
    }
  }
  const landmarks = [...input.landmarks, ...estimates]
  const base = plumbBaseX(view, landmarks, input, 0)
  const plumbX = base === null ? null : base + width / 2
  if (plumbX !== null) {
    // Use the same plumb anchors, body midpoints and patient-relative directions as the
    // report, but express the uncalibrated displacement as a fraction of the frame.
    const byId = new Map(landmarks.map((p) => [p.id, p]))
    for (const { def, side } of viewMeasurements(view)) {
      if (def.overlay.kind !== 'plumb') continue
      const source = def.source(side).landmarks
      const target = def.overlay.point
      const ids = typeof target === 'string' ? [target] : target
      const xs = ids.map((role) => byId.get(source[role]!)?.x)
      if (xs.some((x) => x === undefined)) continue
      const x = xs.reduce<number>((sum, n) => sum + n!, 0) / xs.length
      const value = ((x - plumbX) * (near ? facing : 1) * 100) / width
      const direction = directionOf(def, value)
      extra.push({
        key: resultKey(def.id, side),
        label: def.label,
        estimated: true,
        value:
          Math.abs(round1(value)).toFixed(1) + '% width' + (direction ? ' – ' + direction : ''),
      })
    }
  }
  return { estimates, extra, plumbX, markers }
}
