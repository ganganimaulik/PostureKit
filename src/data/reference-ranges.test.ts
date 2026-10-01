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
})
