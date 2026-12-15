import { CircleCheck, CircleDashed, CircleX, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { Status } from '@/core'
import { cn } from '@/lib/utils'

const STATUS: Readonly<
  Record<Status, { label: string; className: string; icon: typeof CircleCheck }>
> = {
  normal: {
    label: 'In range',
    className: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    icon: CircleCheck,
  },
  borderline: {
    label: 'Borderline',
    className: 'border-amber-300 bg-amber-50 text-amber-900',
    icon: TriangleAlert,
  },
  abnormal: {
    label: 'Out of range',
    className: 'border-red-300 bg-red-50 text-red-900',
    icon: CircleX,
  },
  unrated: { label: 'Unrated', className: 'text-muted-foreground', icon: CircleDashed },
}

/** A result's status in words and an icon as well as colour (docs/SPEC.md §11). */
export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const { label, className: tone, icon: Icon } = STATUS[status]
  return (
    <Badge variant="outline" className={cn('gap-1', tone, className)}>
      <Icon aria-hidden />
      {label}
    </Badge>
  )
}
