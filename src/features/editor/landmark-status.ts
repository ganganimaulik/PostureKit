import type { Landmark } from '@/core'

const SOURCE = { ai: 'AI', estimated: 'Estimated', manual: 'Placed by hand' } as const

/** "AI 96 %", "Placed by hand", "Not placed". */
export function landmarkStatus(landmark: Landmark | undefined): string {
  if (!landmark) return 'Not placed'
  const confidence =
    landmark.source === 'ai' && landmark.confidence !== undefined
      ? ` ${Math.round(landmark.confidence * 100)} %`
      : ''
  return `${SOURCE[landmark.source]}${confidence}`
}
