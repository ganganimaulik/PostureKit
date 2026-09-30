import { createBrowserRouter, type RouteObject } from 'react-router'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { PatientDetailPage } from '@/features/patients/PatientDetailPage'
import { PatientsPage } from '@/features/patients/PatientsPage'
import { ClinicSetupPage } from '@/features/settings/ClinicSetupPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { AppShell } from './layouts/AppShell'
import { NotFoundPage } from './NotFoundPage'
import { RouteError } from './RouteError'
import { RouteLoading } from './RouteLoading'

export const routes: RouteObject[] = [
  {
    path: '/setup',
    Component: ClinicSetupPage,
    ErrorBoundary: RouteError,
  },
  {
    path: '/',
    Component: AppShell,
    ErrorBoundary: RouteError,
    HydrateFallback: RouteLoading,
    children: [
      {
        // Errors inside a page keep the shell (sidebar) usable.
        ErrorBoundary: RouteError,
        children: [
          { index: true, Component: DashboardPage },
          { path: 'patients', Component: PatientsPage },
          { path: 'patients/:patientId', Component: PatientDetailPage },
          { path: 'settings', Component: SettingsPage },
          {
            // Lazy chunk: capture (MediaPipe), the Konva editor and react-pdf load from here.
            path: 'assessments/:assessmentId/:step',
            lazy: {
              Component: async () =>
                (await import('@/features/assessments/AssessmentWizardPage')).AssessmentWizardPage,
            },
          },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
]

export function createAppRouter() {
  return createBrowserRouter(routes)
}
