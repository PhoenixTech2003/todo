import { CalendarDays, Clock, Flag } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { GutterTone } from '@/lib/todo-time'
import { gutterTime } from '@/lib/todo-time'
import { cn } from '@/lib/utils'

/**
 * The pieces every task row in the app is built from, so a task reads the
 * same in Today, the inbox, a list and the Notes section:
 *
 *   ( )  Title ↻                                        [ Due ]
 *        ⚑ High   ▢ Personal › Routine   ☑ 2/5
 */

export type Priority = 'high' | 'medium' | 'low' | 'none'

/** Priority as the ring of the checkbox and the colour of its flag. */
export const PRIORITY_RING: Record<Priority, string> = {
  high: 'border-destructive bg-destructive/10 hover:bg-destructive/20',
  medium: 'border-chart-4 bg-chart-4/10 hover:bg-chart-4/20',
  low: 'border-chart-2 bg-chart-2/10 hover:bg-chart-2/20',
  none: 'border-muted-foreground/45 hover:border-primary hover:bg-primary/10',
}
const PRIORITY_TEXT: Record<Priority, string> = {
  high: 'text-destructive',
  medium: 'text-chart-4',
  low: 'text-chart-2',
  none: '',
}
const PRIORITY_LABEL = { high: 'High', medium: 'Medium', low: 'Low' }

const DUE_TONE: Record<GutterTone, string> = {
  late: 'bg-destructive/12 text-destructive',
  now: 'bg-primary/12 text-primary',
  soon: 'bg-muted text-foreground/80',
  later: 'bg-muted/60 text-muted-foreground',
  none: '',
}

/** When it is due, as one quiet pill; loud only when it is today or late. */
export function DuePill({
  dueDate,
  dueTime,
  status,
  className,
}: {
  dueDate?: string
  dueTime?: string
  status?: string
  className?: string
}) {
  const due = gutterTime(dueDate, dueTime, status)
  if (due.tone === 'none') return null
  const done = status === 'completed'
  const Icon = due.icon === 'clock' ? Clock : CalendarDays
  return (
    <span
      title={due.long}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap tabular-nums',
        done ? 'text-muted-foreground/60' : DUE_TONE[due.tone],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {due.short}
      {due.time && <span className="opacity-75">{due.time}</span>}
    </span>
  )
}

/** One fact on the row's second line: an icon and a few words. */
export function Meta({
  icon: Icon,
  children,
  className,
}: {
  icon: LucideIcon
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn('inline-flex min-w-0 items-center gap-1.5', className)}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{children}</span>
    </span>
  )
}

export function PriorityMeta({ priority }: { priority: Priority }) {
  if (priority === 'none') return null
  return (
    <Meta icon={Flag} className={cn('font-medium', PRIORITY_TEXT[priority])}>
      {PRIORITY_LABEL[priority]}
    </Meta>
  )
}

/** The second line under a title: small, muted, wraps on narrow screens. */
export function MetaLine({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {children}
    </div>
  )
}
