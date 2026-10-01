import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { createRoutes } from '@/app/router'
import { deleteAllData, patientsRepo, settingsRepo } from '@/data'

beforeEach(async () => {
  await deleteAllData()
  await settingsRepo.completeSetup()
})

const renderAt = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(createRoutes(), { initialEntries: [path] })} />)

describe('PatientsPage', () => {
  it('shows an empty state with a way to add the first patient', async () => {
    renderAt('/patients')
    expect(await screen.findByText('No patients yet')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Add patient' })[0]).toHaveAttribute(
      'href',
      '/patients/new',
    )
  })

  it('lists patients and filters by name or code', async () => {
    await patientsRepo.create({
      patientCode: 'P-0001',
      fullName: 'Asha Rao',
      sex: 'female',
      dob: '1990-04-12',
    })
    await patientsRepo.create({ patientCode: 'P-0002', fullName: 'Vikram Shah', sex: 'male' })
    const user = userEvent.setup()
    renderAt('/patients')

    const table = await screen.findByRole('table')
    expect(within(table).getByRole('link', { name: 'Asha Rao' })).toBeInTheDocument()
    expect(within(table).getByRole('link', { name: 'Vikram Shah' })).toBeInTheDocument()

    await user.type(screen.getByRole('searchbox', { name: 'Search patients' }), 'p-0002')
    expect(await screen.findByText('Vikram Shah')).toBeInTheDocument()
    await screen.findByRole('table')
    expect(screen.queryByText('Asha Rao')).not.toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox', { name: 'Search patients' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search patients' }), 'nobody')
    expect(await screen.findByText('No matching patients')).toBeInTheDocument()
  })
})
