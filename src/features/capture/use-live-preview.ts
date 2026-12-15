import { useEffect, useState, type RefObject } from 'react'
import type { ViewDefinition, ViewId } from '@/core'
import { captureVideoFrame } from '@/lib/image'
import { describePoseStatus, loadPoseEstimator, usePoseStatus } from '@/pose'
import { detectView, stableView } from './detect-view'
import { liveResults } from './live-results'
import { findPelvicMarkers } from './pelvic-markers'
import { hasCameraFrame } from './use-camera'

type Reading = ReturnType<typeof liveResults>

export function useLivePreview(
  video: RefObject<HTMLVideoElement | null>,
  stream: MediaStream | null,
  view: ViewId | undefined,
  turns: number,
  pelvicMarkers: boolean,
  auto?: readonly ViewDefinition[],
) {
  const status = usePoseStatus()
  const [sample, setSample] = useState<{
    stream: MediaStream
    view: ViewId
    turns: number
    pelvicMarkers: boolean
    auto?: readonly ViewDefinition[]
    detected?: ViewId
    reading?: Reading | null
  }>()
  useEffect(() => {
    if (!stream || !view) return
    const stabilize = stableView()
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const canvas = document.createElement('canvas')
    const poll = async () => {
      const start = performance.now()
      try {
        const model = await loadPoseEstimator()
        if (stopped) return
        const node = video.current
        let reading: Reading | undefined
        let detected: ViewId | undefined
        if (node && !document.hidden && hasCameraFrame(node, stream)) {
          captureVideoFrame(node, turns, canvas, 960)
          const poses = await model.detectImage(canvas, { view })
          if (stopped) return
          if (auto) detected = stabilize(detectView(poses, canvas), performance.now())
          const target = auto ? auto.find((d) => d.id === detected)?.id : view
          if (target) {
            reading = liveResults(
              target,
              poses,
              canvas,
              pelvicMarkers
                ? (hip, shoulder) => findPelvicMarkers(canvas, hip, shoulder)
                : undefined,
            )
          } else {
            // Keep tracking visible through transitions without showing the previous angles.
            const hint =
              poses.length === 0
                ? 'Move into frame'
                : poses.length > 1
                  ? 'Keep only the patient in frame'
                  : detected
                    ? 'View not pending. Change position or choose a view.'
                    : 'Hold still for 1 second or choose a position.'
            reading = {
              width: canvas.width,
              height: canvas.height,
              hint,
              measurements: [],
              points: poses.length === 1 ? poses[0]?.keypoints : undefined,
              plumbX: undefined,
              markers: undefined,
            }
          }
        } else stabilize(undefined, performance.now())
        setSample({ stream, view, turns, pelvicMarkers, auto, detected, reading })
        // Let the camera and controls paint. Slow devices skip frames instead of queuing them.
        timer = setTimeout(() => void poll(), Math.max(50, 125 - (performance.now() - start)))
      } catch {
        if (!stopped) setSample({ stream, view, turns, pelvicMarkers, auto, reading: null })
      }
    }
    void poll()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [video, stream, view, turns, pelvicMarkers, auto])
  const current =
    sample &&
    sample.auto === auto &&
    sample.stream === stream &&
    sample.view === view &&
    sample.turns === turns &&
    sample.pelvicMarkers === pelvicMarkers
      ? sample
      : undefined
  return {
    detected: current?.detected,
    reading: current?.reading,
    message:
      current && current.reading === null
        ? auto
          ? 'Live readings unavailable. Choose a position to take photos.'
          : 'Live readings unavailable. You can still take photos.'
        : status.state === 'loading'
          ? describePoseStatus(status)
          : 'Finding landmarks…',
  }
}
