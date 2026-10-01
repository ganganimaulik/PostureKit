import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { assessmentsRepo, deleteAllData, patientsRepo, settingsRepo } from '@/data'
import { RouteError } from './RouteError'
import { createRoutes } from './router'

beforeEach(async () => {
  await deleteAllData()
  await settingsRepo.completeSetup({ clinicName: 'Spine Care' })
})

function renderAt(path: string) {
  const router = createMemoryRouter(createRoutes(), { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

describe('first run', () => {
  it('redirects to clinic setup until it is done or skipped', async () => {
    await deleteAllData()
    const router = renderAt('/patients')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Set up your clinic' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/setup')
  })
})

describe('app shell', () => {
  it('renders the dashboard with the main navigation and the clinic name', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(await screen.findByText('Spine Care')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const links = within(nav).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(['Dashboard', 'Patients', 'Settings'])
    expect(within(nav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('navigates between pages from the sidebar', async () => {
    const user = userEvent.setup()
    const router = renderAt('/')
    const nav = await screen.findByRole('navigation', { name: 'Main' })

    await user.click(within(nav).getByRole('link', { name: 'Patients' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Patients' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/patients')

    await user.click(within(nav).getByRole('link', { name: 'Settings' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    // /settings opens the first section.
    expect(await screen.findByRole('heading', { level: 2, name: 'Clinic' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/settings/clinic')
  })

  it('shows not found for unknown paths and keeps the shell', async () => {
    renderAt('/no-such-page')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
  })

  it('lazy-loads the new-assessment page and the wizard steps', async () => {
    renderAt('/assessments/new')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'New assessment' }),
    ).toBeInTheDocument()
  })

  it('opens a draft on its capture step', async () => {
    const patient = await patientsRepo.create({
      patientCode: 'P-0001',
      fullName: 'Asha Rao',
      sex: 'female',
    })
    const draft = await assessmentsRepo.create({
      patientId: patient.id,
      protocol: 'standing',
      assessedAt: '2026-10-01',
    })
    const router = renderAt(`/assessments/${draft.id}`)
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Standing assessment' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/assessments/${draft.id}/capture`)
    const steps = screen.getByRole('navigation', { name: 'Assessment steps' })
    expect(within(steps).getByRole('link', { name: /Capture/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(await screen.findAllByRole('heading', { level: 3 })).toHaveLength(5)
  })

  it('shows not found for an unknown assessment', async () => {
    renderAt('/assessments/nope/capture')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()
  })

  it('renders clinic setup outside the shell', async () => {
    renderAt('/setup')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Set up your clinic' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })
})

describe('RouteError', () => {
  it('shows the error message with recovery actions', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = () => {
      throw new Error('Broken page')
    }
    const router = createMemoryRouter([{ path: '/', Component: Broken, ErrorBoundary: RouteError }])
    render(<RouterProvider router={router} />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong')
    expect(alert).toHaveTextContent('Broken page')
    expect(within(alert).getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(within(alert).getByRole('link', { name: 'Go to dashboard' })).toHaveAttribute(
      'href',
      '/',
    )
    vi.restoreAllMocks()
  })
})
