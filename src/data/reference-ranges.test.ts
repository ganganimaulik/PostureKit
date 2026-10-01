import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { referenceRangesRepo } from './reference-ranges'
import { clearDatabase } from './test-helpers'

beforeEach(clearDatabase)

describe('referenceRangesRepo', () => {
  it('lists the clinic overrides', async () => {
    expect(await referenceRangesRepo.list()).toEqual([])
    const row = { measurementId: 'cva', sex: 'any' as const, normalMin: 52 }
    await db.referenceRanges.add(row)
    expect(await referenceRangesRepo.list()).toEqual([row])
  })

  it('sets one cell per measurement and sex, and resets it', async () => {
    await referenceRangesRepo.set({ measurementId: 'q_angle', sex: 'male', normalMin: 10 })
    await referenceRangesRepo.set({
      measurementId: 'q_angle',
      sex: 'male',
      normalMin: 11,
      note: 'Clinic',
    })
    await referenceRangesRepo.set({ measurementId: 'q_angle', sex: 'female', normalMin: 14 })
    expect(await referenceRangesRepo.list()).toHaveLength(2)
    expect(await db.referenceRanges.get(['q_angle', 'male'])).toMatchObject({ normalMin: 11 })
    await referenceRangesRepo.reset('q_angle', 'male')
    expect((await referenceRangesRepo.list()).map((r) => r.sex)).toEqual(['female'])
  })
})
