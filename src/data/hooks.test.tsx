import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { usePatient } from './hooks'
import { patientsRepo } from './patients'
import { clearDatabase, patientInput } from './test-helpers'

beforeEach(clearDatabase)

describe('id-keyed live queries', () => {
  it('report loading for a new id instead of the previous id’s result', async () => {
    const asha = await patientsRepo.create(patientInput())
    const ravi = await patientsRepo.create(
      patientInput({ patientCode: 'P-0002', fullName: 'Ravi Kumar' }),
    )
    const seen: (string | null | undefined)[] = []
    const { result, rerender } = renderHook(
      ({ id }: { id: string | undefined }) => {
        const patient = usePatient(id)
        seen.push(patient === undefined ? undefined : (patient?.fullName ?? null))
        return patient
      },
      { initialProps: { id: undefined as string | undefined } },
    )
    await waitFor(() => expect(result.current).toBeNull())

    rerender({ id: asha.id })
    // Not the "not found" left over from the undefined id.
    expect(result.current).toBeUndefined()
    await waitFor(() => expect(result.current?.fullName).toBe('Asha Rao'))

    rerender({ id: ravi.id })
    expect(result.current).toBeUndefined()
    await waitFor(() => expect(result.current?.fullName).toBe('Ravi Kumar'))
    // Asha never shows under Ravi's id, and "not found" only for the undefined id.
    const afterRavi = seen.slice(seen.lastIndexOf(undefined))
    expect(afterRavi).not.toContain('Asha Rao')
    expect(seen.filter((name) => name === null).length).toBeGreaterThan(0)
  })
})
