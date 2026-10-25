import { useState } from 'react'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { Plus } from 'lucide-react'
import {
  MAX_REASON_LENGTH,
  cleanReason,
} from '@todo/backend/convex/habits/slips'
import type { ReactNode } from 'react'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'

/**
 * Logs a slip on a habit to break. The reason is typed or picked from the
 * ones already logged, so the same trigger is always spelled the same way and
 * can be counted.
 */
export function SlipLogger({
  habitId,
  date,
  today,
  open,
  onOpenChange,
  children,
}: {
  habitId: string
  date: string
  today: string
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  const [query, setQuery] = useState('')
  const reasons = useLocalQuery(
    'getSlipReasons',
    open ? { habitId, query } : 'skip',
  )
  const toggle = useLocalMutation('toggleHabitCompletion')
  const typed = cleanReason(query)
  const known =
    !!typed &&
    !!reasons?.some(
      (r) => r.reason.toLocaleLowerCase() === typed.toLocaleLowerCase(),
    )

  function close(next: boolean) {
    onOpenChange(next)
    if (!next) setQuery('')
  }

  function log(reason: string | null) {
    close(false)
    toggle({ habitId, date, completed: true, reason })
      .then(() =>
        toast(
          date === today
            ? 'Slip logged. Tomorrow starts a new run.'
            : `Slip logged for ${format(new Date(`${date}T12:00:00`), 'EEE d MMM')}.`,
        ),
      )
      .catch((error: Error) => toast.error(error.message))
  }

  return (
    <Popover open={open} onOpenChange={close}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <p className="label-meta border-b border-hairline px-3 pt-2.5 pb-2 text-muted-foreground">
          {date === today
            ? 'Slipped today'
            : `Slipped on ${format(new Date(`${date}T12:00:00`), 'EEE d MMM')}`}
        </p>
        <Command shouldFilter={false} loop>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="What led to it?"
            maxLength={MAX_REASON_LENGTH}
          />
          <CommandList>
            {typed && !known && (
              <CommandGroup>
                <CommandItem value={`new:${typed}`} onSelect={() => log(typed)}>
                  <Plus />
                  <span className="truncate">Log “{typed}”</span>
                </CommandItem>
              </CommandGroup>
            )}
            {!!reasons?.length && (
              <CommandGroup heading={query ? 'Logged before' : 'Your reasons'}>
                {reasons.slice(0, 8).map((r) => (
                  <CommandItem
                    key={r.reason}
                    value={`reason:${r.reason}`}
                    onSelect={() => log(r.reason)}
                  >
                    <span className="min-w-0 flex-1 truncate">{r.reason}</span>
                    <span
                      data-numeric
                      className="font-mono text-[10px] text-muted-foreground"
                    >
                      ×{r.count}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            <CommandSeparator />
            <CommandGroup>
              <CommandItem value="no-reason" onSelect={() => log(null)}>
                <span className="text-muted-foreground">
                  Log without a reason
                </span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
