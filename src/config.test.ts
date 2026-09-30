import { describe, expect, it } from 'vitest'
import { ALGORITHM_VERSION, FEATURES } from './config'

describe('config', () => {
  it('uses the fake pose estimator in unit tests (.env.test)', () => {
    expect(FEATURES.poseEstimator).toBe('fake')
  })

  it('versions the algorithm as posture-YYYY.MM', () => {
    expect(ALGORITHM_VERSION).toMatch(/^posture-\d{4}\.\d{2}$/)
  })
})
