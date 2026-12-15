import { createBrowserRouter, redirect, type RouteObject } from 'react-router'
import { assessmentsRepo } from '@/data'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { PatientDetailPage } from '@/features/patients/PatientDetailPage'
import { PatientsPage } from '@/features/patients/PatientsPage'
import { SettingsLayout } from '@/features/settings/SettingsLayout'
import { AppShell } from './layouts/AppShell'
import { requireSetup } from './loaders'
import { NotFoundPage } from './NotFoundPage'
import { RouteError } from './RouteError'
import { RouteLoading } from './RouteLoading'

// Lazy chunks keep zod, react-hook-form and fflate (and later MediaPipe, Konva and react-pdf)
// out of the initial bundle.
const patientForm = async () =>
  (await import('@/features/patients/PatientFormPage')).PatientFormPage

/**
 * Fresh route objects for each router: React Router marks object-form `lazy` entries as loaded
 * by mutating them, so route objects must not be shared between routers (as tests do).
 */
export const createRoutes = (): RouteObject[] => [
  {
    path: '/setup',
    lazy: {
      Component: async () => (await import('@/features/settings/ClinicSetupPage')).ClinicSetupPage,
    },
    ErrorBoundary: RouteError,
    HydrateFallback: RouteLoading,
  },
  {
    path: '/',
    Component: AppShell,
    loader: requireSetup,
    ErrorBoundary: RouteError,
    HydrateFallback: RouteLoading,
    children: [
      {
        // Errors inside a page keep the shell (sidebar) usable.
        ErrorBoundary: RouteError,
        children: [
          { index: true, Component: DashboardPage },
          { path: 'patients', Component: PatientsPage },
          { path: 'patients/new', lazy: { Component: patientForm } },
          { path: 'patients/:patientId', Component: PatientDetailPage },
          {
            path: 'patients/:patientId/movement',
            lazy: {
              Component: async () =>
                (await import('@/features/movement/MovementPage')).MovementPage,
            },
          },
          { path: 'patients/:patientId/edit', lazy: { Component: patientForm } },
          {
            path: 'patients/:patientId/compare',
            lazy: {
              Component: async () => (await import('@/features/compare/ComparePage')).ComparePage,
            },
          },
          {
            path: 'settings',
            Component: SettingsLayout,
            children: [
              { index: true, loader: () => redirect('/settings/clinic') },
              {
                path: 'clinic',
                lazy: {
                  Component: async () =>
                    (await import('@/features/settings/ClinicSettingsPage')).ClinicSettingsPage,
                },
              },
              {
                path: 'ranges',
                lazy: {
                  Component: async () =>
                    (await import('@/features/settings/ReferenceRangesPage')).ReferenceRangesPage,
                },
              },
              {
                path: 'data',
                lazy: {
                  Component: async () =>
                    (await import('@/features/settings/DataSettingsPage')).DataSettingsPage,
                },
              },
            ],
          },
          {
            path: 'assessments/new',
            lazy: {
              Component: async () =>
                (await import('@/features/assessments/NewAssessmentPage')).NewAssessmentPage,
            },
          },
          {
            // The wizard; capture loads MediaPipe on demand (and later the Konva editor and
            // react-pdf).
            path: 'assessments/:assessmentId',
            lazy: {
              Component: async () =>
                (await import('@/features/assessments/AssessmentLayout')).AssessmentLayout,
            },
            children: [
              {
                // Drafts open where photos are added; finalized ones on their results.
                index: true,
                loader: async ({ params }) => {
                  const assessment = await assessmentsRepo.get(params.assessmentId ?? '')
                  const step = assessment?.status === 'finalized' ? 'review' : 'capture'
                  return redirect(`/assessments/${params.assessmentId}/${step}`)
                },
              },
              {
                path: 'setup',
                lazy: {
                  Component: async () =>
                    (await import('@/features/assessments/SetupStep')).SetupStep,
                },
              },
              {
                path: 'capture',
                lazy: {
                  Component: async () =>
                    (await import('@/features/assessments/CaptureStep')).CaptureStep,
                },
              },
              {
                path: 'analyse',
                lazy: {
                  Component: async () =>
                    (await import('@/features/assessments/AnalyseStep')).AnalyseStep,
                },
              },
              {
                path: 'review',
                lazy: {
                  Component: async () => (await import('@/features/review/ReviewStep')).ReviewStep,
                },
              },
              {
                path: 'report',
                lazy: {
                  Component: async () => (await import('@/features/reports/ReportStep')).ReportStep,
                },
              },
            ],
          },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
]

export function createAppRouter() {
  return createBrowserRouter(createRoutes())
}
