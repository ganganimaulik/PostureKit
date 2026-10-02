import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { registerServiceWorker } from '@/app/pwa-register'
import { createAppRouter } from '@/app/router'
import { Toaster } from '@/components/ui/sonner'
import './index.css'

// Create the data router once, outside React (it must not live in component state).
const router = createAppRouter()

if (import.meta.env.PROD) registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
    <Toaster />
  </StrictMode>,
)
