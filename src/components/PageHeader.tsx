import type { ReactNode } from 'react'
import { APP_NAME } from '@/config'

interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
}

/** Page title (also sets the document title), optional description and action buttons. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <title>{`${title} · ${APP_NAME}`}</title>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}
