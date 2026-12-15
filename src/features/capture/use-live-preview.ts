import { useEffect, useState, type RefObject } from 'react'
import type { ViewId } from '@/core'
import { captureVideoFrame } from '@/lib/image'
import { describePoseStatus, loadPoseEstimator, usePoseStatus } from '@/pose'
import { liveResults } from './live-results'
import { hasCameraFrame } from './use-camera'

type Reading = ReturnType<typeof liveResults>

export function useLivePreview(
  video: RefObject<HTMLVideoElement | null>,
  stream: MediaStream | null,
  view: ViewId | undefined,
  turns: number,
) {
  const status = usePoseStatus()
  const [sample, setSample] = useState<{
    stream: MediaStream
    view: ViewId
    turns: number
    reading: Reading | null
  }>()
  useEffect(() => {
    if (!stream || !view) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    const canvas = document.createElement('canvas')
    const poll = async () => {
      const start = performance.now()
      try {
        const model = await loadPoseEstimator()
        if (stopped) return
        const node = video.current
        let reading = null
        if (node && !document.hidden && hasCameraFrame(node, stream)) {
          captureVideoFrame(node, turns, canvas, 960)
          const poses = await model.detectImage(canvas, { view })
          if (stopped) return
          reading = liveResults(view, poses, canvas)
        }
        setSample({ stream, view, turns, reading })
        // Let the camera and controls paint. Slow devices skip frames instead of queuing them.
        timer = setTimeout(() => void poll(), Math.max(50, 125 - (performance.now() - start)))
      } catch {
        if (!stopped) setSample({ stream, view, turns, reading: null })
      }
    }
    void poll()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [video, stream, view, turns])
  const current =
    sample && sample.stream === stream && sample.view === view && sample.turns === turns
      ? sample
      : undefined
  return {
    reading: current?.reading,
    message:
      current && !current.reading
        ? 'Live readings unavailable. You can still take photos.'
        : status.state === 'loading'
          ? describePoseStatus(status)
          : 'Finding landmarks…',
  }
}
