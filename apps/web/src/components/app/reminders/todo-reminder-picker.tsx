import { useState } from 'react'
import { addHours, format, startOfHour } from 'date-fns'
import { Bell, BellOff, Check, Plus, Smartphone, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  MAX_REMINDERS,
  describeReminders,
  describeTodoReminder,
  remindersOf,
  todoReminderPresets,
} from '@todo/backend/convex/notifications/reminderTimes'
import type { Todo } from '@/types/global'
import { useLocalMutation } from '@/state/hooks'
import { Button } from '@/components/ui/button'
import { DateLeaf } from '@/components/app/todos/date-leaf'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'

/**
 * A todo's push reminders, as many as wanted. They are set here like any
 * other field and synced, but only the mobile app receives the notifications.
 */
export function TodoReminderPicker({ todo }: { todo: Todo }) {
  const setReminders = useLocalMutation('setTodoReminders')
  const [open, setOpen] = useState(false)
  const current = remindersOf(todo)
  const full = current.length >= MAX_REMINDERS
  const [custom, setCustom] = useState(() =>
    todo.dueDate
      ? new Date(`${todo.dueDate}T09:00`)
      : addHours(startOfHour(new Date()), 1),
  )
  const customAt = custom.getTime()

  function set(reminders: Array<number>) {
    setReminders({ todoId: todo._id, reminders }).catch((error: Error) =>
      toast.error(error.message),
    )
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex items-center gap-2 rounded-sm text-left transition-colors hover:text-foreground',
            current.length ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          <Bell
            className={cn('size-3.5', current.length && 'text-primary')}
            aria-hidden
          />
          {current.length ? describeReminders(current) : 'Add a reminder'}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 overflow-hidden p-0">
        {current.length > 0 && (
          <ul className="space-y-1 border-b border-hairline p-2">
            {current.map((at) => (
              <li
                key={at}
                className={cn(
                  'flex items-center justify-between rounded-md px-2 py-1.5 text-sm',
                  at <= Date.now() && 'text-muted-foreground',
                )}
              >
                <span className="flex items-center gap-2">
                  <Bell className="size-3.5 text-primary" aria-hidden />
                  {describeTodoReminder(at)}
                  {at <= Date.now() && ' · sent'}
                </span>
                <button
                  type="button"
                  aria-label={`Remove the reminder for ${describeTodoReminder(at)}`}
                  className="rounded-sm text-muted-foreground transition-colors hover:text-foreground"
                  onClick={() => set(current.filter((other) => other !== at))}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="space-y-1 p-2">
          {todoReminderPresets(todo.dueDate, todo.dueTime).map((preset) => {
            const on = current.includes(preset.at)
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={on}
                disabled={!on && full}
                onClick={() =>
                  set(
                    on
                      ? current.filter((at) => at !== preset.at)
                      : [...current, preset.at],
                  )
                }
                className={cn(
                  'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent disabled:opacity-50',
                  on && 'text-primary',
                )}
              >
                <span className="flex items-center gap-2">
                  {on && <Check className="size-3.5" aria-hidden />}
                  {preset.label}
                </span>
                <span
                  data-numeric
                  className="font-mono text-[11px] text-muted-foreground"
                >
                  {format(preset.at, 'EEE HH:mm')}
                </span>
              </button>
            )
          })}
        </div>
        {/* The same month sheet and time rail every date is picked on. */}
        <div className="border-t border-hairline bg-surface-sunken/60">
          <span className="label-meta block px-3 pt-2.5 text-muted-foreground">
            Or add a moment
          </span>
          <DateLeaf value={custom} onChange={setCustom} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-hairline px-3 py-2.5">
          {current.length ? (
            <Button
              variant="ghost"
              size="sm"
              className="gap-2 text-muted-foreground"
              onClick={() => set([])}
            >
              <BellOff className="size-3.5" />
              Turn off all
            </Button>
          ) : (
            <span />
          )}
          <Button
            size="sm"
            className="gap-1.5"
            disabled={
              customAt <= Date.now() || full || current.includes(customAt)
            }
            onClick={() => set([...current, customAt])}
          >
            <Plus className="size-3.5" />
            Add {format(custom, 'd MMM HH:mm')}
          </Button>
        </div>
        <p className="flex items-center gap-1.5 border-t border-hairline px-3 py-2 text-[11px] text-muted-foreground">
          <Smartphone className="size-3" aria-hidden />
          Delivered as push notifications to the mobile app.
        </p>
      </PopoverContent>
    </Popover>
  )
}
