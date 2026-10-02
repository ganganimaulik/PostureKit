import { describe, expect, it } from 'vitest'
import { isNearlyFull } from './storage'

describe('isNearlyFull', () => {
  it('warns from 90 % of the quota', () => {
    expect(isNearlyFull({ usage: 89, quota: 100, persisted: true })).toBe(false)
    expect(isNearlyFull({ usage: 90, quota: 100, persisted: true })).toBe(true)
  })

  it('stays quiet when the browser reports no usage or quota', () => {
    expect(isNearlyFull({ persisted: null })).toBe(false)
    expect(isNearlyFull({ usage: 10, quota: 0, persisted: false })).toBe(false)
  })
})
