import { useState } from 'react'
import { Outlet } from 'react-router'
import { BackupReminder } from '@/components/BackupReminder'
import { StorageWarning } from '@/components/StorageWarning'
import { UpdateBanner } from '@/components/UpdateBanner'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { APP_NAME } from '@/config'
import { useSettings } from '@/data'
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query'
import { AppSidebar } from './AppSidebar'

/**
 * Desktop (1280 px and up) starts with the sidebar expanded. Tablet (768–1279 px, the main
 * capture device) starts with the icon rail so capture and the editor get the width. Phone
 * (below 768 px) opens the sidebar as a sheet. A manual toggle holds until the viewport
 * crosses the desktop breakpoint.
 */
export function AppShell() {
  const settings = useSettings()
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [toggled, setToggled] = useState<{ isDesktop: boolean; open: boolean } | null>(null)
  const open = toggled?.isDesktop === isDesktop ? toggled.open : isDesktop

  return (
    <TooltipProvider>
      <SidebarProvider open={open} onOpenChange={(next) => setToggled({ isDesktop, open: next })}>
        <a
          href="#main"
          className="sr-only rounded-md bg-background px-3 py-2 text-sm font-medium focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:ring-2 focus:ring-ring"
        >
          Skip to content
        </a>
        <AppSidebar clinicName={settings?.clinicName} />
        <SidebarInset id="main" tabIndex={-1} className="outline-none">
          <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-3">
            <SidebarTrigger />
            {/* On phones the sidebar (and its branding) is hidden in a sheet. */}
            <span className="text-sm font-semibold md:hidden">{APP_NAME}</span>
          </header>
          <div className="flex-1 p-4 md:p-6">
            <UpdateBanner />
            <StorageWarning />
            <BackupReminder settings={settings} />
            <Outlet />
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
