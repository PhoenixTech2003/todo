import type { GutterTone } from '@/lib/todo-time'
import { GUTTER } from '@/components/app/docket'
import { dueTile, gutterInk, gutterTime } from '@/lib/todo-time'
import { cn } from '@/lib/utils'

/** The strip at the top of the page: only what needs you today is loud. */
const BAND: Record<GutterTone, string> = {
  late: 'bg-destructive text-white',
  now: 'bg-primary text-primary-foreground',
  soon: 'bg-foreground text-background',
  later: 'bg-muted-foreground/25 text-foreground/70',
  none: 'bg-muted text-muted-foreground',
}

/**
 * An entry's due date at a glance, as a tear-off calendar page in the gutter.
 * Entries without a date keep a quiet dash so the column still lines up.
 */
export function DueMark({
  dueDate,
  dueTime,
  status,
  muted,
}: {
  dueDate?: string
  dueTime?: string
  status?: string
  muted?: boolean
}) {
  const tile = dueTile(dueDate, dueTime, status)

  if (!tile) {
    const due = gutterTime(dueDate, dueTime, status)
    return (
      <span
        title={due.long}
        className={cn(
          'mt-0.5 font-mono text-[11px] leading-5 font-semibold',
          GUTTER,
          muted ? 'text-muted-foreground/40' : gutterInk[due.tone],
        )}
      >
        {due.short}
      </span>
    )
  }

  return (
    <span className={cn('flex justify-end', GUTTER)}>
      <span
        title={tile.long}
        aria-label={`Due ${tile.long}`}
        className={cn(
          'flex min-w-11 flex-col overflow-hidden rounded-md border border-hairline bg-card text-center',
          'shadow-[inset_0_1px_0_0_var(--edge-highlight),var(--elev-1)]',
          muted && 'opacity-45 grayscale',
        )}
      >
        <span
          className={cn(
            'px-1.5 py-px font-mono text-[8.5px] leading-3 font-bold tracking-[0.14em] uppercase',
            BAND[tile.tone],
          )}
        >
          {tile.band}
        </span>
        <span
          data-numeric
          className={cn(
            'px-1.5 pt-0.5 font-mono leading-5 font-semibold tabular-nums',
            tile.body.includes(':') ? 'text-[12px]' : 'text-[15px]',
            tile.tone === 'late' ? 'text-destructive' : 'text-foreground',
          )}
        >
          {tile.body}
        </span>
        {tile.foot ? (
          <span
            data-numeric
            className="border-t border-dashed border-hairline px-1.5 pb-px font-mono text-[9px] leading-3.5 text-muted-foreground tabular-nums"
          >
            {tile.foot}
          </span>
        ) : (
          <span className="h-1" />
        )}
      </span>
    </span>
  )
}
