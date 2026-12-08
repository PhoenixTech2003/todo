import { CalendarDays, Clock } from 'lucide-react'
import type { GutterTime } from '@/lib/todo-time'
import { GUTTER } from '@/components/app/docket'
import { gutterInk } from '@/lib/todo-time'
import { cn } from '@/lib/utils'

/**
 * An entry's due date at a glance, in the gutter: a calendar and the day, with
 * the time beneath it — or, for today, a clock and only the time.
 */
export function DueMark({ due, muted }: { due: GutterTime; muted?: boolean }) {
  const Icon =
    due.icon === 'clock' ? Clock : due.icon === 'calendar' ? CalendarDays : null
  return (
    <span
      data-numeric
      title={due.long}
      className={cn(
        'mt-0.5 flex flex-col items-end font-mono text-[11px] leading-5 font-semibold',
        GUTTER,
        muted ? 'text-muted-foreground/40' : gutterInk[due.tone],
      )}
    >
      <span className="flex items-center gap-1">
        {Icon && <Icon aria-hidden className="size-3 shrink-0" />}
        {due.short}
      </span>
      {due.time && (
        <span className="text-[10px] leading-3 font-medium opacity-75">
          {due.time}
        </span>
      )}
    </span>
  )
}
