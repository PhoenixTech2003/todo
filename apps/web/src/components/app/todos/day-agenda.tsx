import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  addDays,
  endOfMonth,
  format,
  parseISO,
  startOfDay,
  startOfMonth,
} from 'date-fns'
import {
  CalendarDays,
  CheckIcon,
  CornerDownRight,
  NotebookPen,
} from 'lucide-react'
import { toast } from 'sonner'
import { isPastDue } from '@todo/backend/convex/todos/due'
import { MonthSheet } from './date-leaf'
import { PRIORITY_SPINE } from './entry-fields'
import type { Priority } from './entry-fields'
import type { LinkProps } from '@tanstack/react-router'
import { useNoteCalendar } from '@/hooks/use-note-calendar'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { dateKey } from '@/lib/calendar-month'
import { cn } from '@/lib/utils'

/**
 * ── What else is on that day ──
 *
 * The due-date month, with every day that already has work marked, beside a
 * panel of one day's todos, subtasks and Notes brainstorming tasks, each with
 * enough to recognise it, a tick, a way to open it and quick moves.
 */

/** One row of a day, whatever it stands for. */
export type AgendaEntry = {
  key: string
  title: string
  time: string
  priority: Priority
  /** Where it lives: `Workspace / List`, `Inbox`, or `Notes · Note`. */
  source: string
  fromNotes: boolean
  /** A subtask's task. */
  parent?: string
  /** A todo's subtask progress. */
  progress?: { done: number; total: number }
  done: boolean
  overdue: boolean
  /** Where opening it goes. */
  link: LinkProps
  move: (dueDate: string) => Promise<unknown>
  toggle: () => Promise<unknown>
}

/** Todos, subtasks and Notes tasks due from one day to another, by day. */
export function useAgenda(from: string, to: string) {
  const { todos } = useLocalQuery('getTodosForDateRange', {
    startDate: from,
    endDate: to,
  })
  const subTasks = useLocalQuery('getSubTasksForDateRange', {
    startDate: from,
    endDate: to,
  })
  const notes = useNoteCalendar(from, to)
  const moveTodo = useLocalMutation('moveTodoToDate')
  const moveSubTask = useLocalMutation('moveSubTaskToDate')
  const toggleTodo = useLocalMutation('toggleTodoStatus')
  const toggleSubTask = useLocalMutation('toggleSubTask')

  const placeOf = (location?: {
    listTitle: string | null
    workspaceTitle: string | null
  }) =>
    location?.listTitle
      ? `${location.workspaceTitle} / ${location.listTitle}`
      : 'Inbox'

  const byDate = new Map<string, Array<AgendaEntry>>()
  const add = (date: string, entry: AgendaEntry) =>
    byDate.set(date, [...(byDate.get(date) ?? []), entry])

  for (const todo of todos) {
    if (!todo.dueDate) continue
    const done = todo.status === 'completed'
    add(todo.dueDate, {
      key: todo._id,
      title: todo.title,
      time: todo.dueTime ?? '',
      priority: todo.priority,
      source: placeOf(todo.location),
      fromNotes: false,
      progress: todo.subTasks.total
        ? { done: todo.subTasks.done, total: todo.subTasks.total }
        : undefined,
      done,
      overdue: todo.status === 'overdue',
      link: { to: '/todos/$todoId', params: { todoId: todo._id } },
      move: (dueDate) => moveTodo({ todoId: todo._id, dueDate }),
      toggle: () =>
        toggleTodo({
          todoId: todo._id,
          status: !done
            ? 'completed'
            : isPastDue({
                  dueDate: todo.dueDate,
                  dueTime: todo.dueTime,
                  timeZone: todo.timeZone ?? undefined,
                })
              ? 'overdue'
              : 'pending',
        }),
    })
  }
  for (const sub of subTasks) {
    if (!sub.dueDate) continue
    add(sub.dueDate, {
      key: sub._id,
      title: sub.title,
      time: sub.dueTime ?? '',
      priority: sub.priority ?? 'none',
      source: placeOf(sub.parent.location),
      fromNotes: false,
      parent: sub.parent.title,
      done: sub.completed,
      overdue: false,
      link: { to: '/todos/$todoId', params: { todoId: sub.todoId } },
      move: (dueDate) => moveSubTask({ subTaskId: sub._id, dueDate }),
      toggle: () =>
        toggleSubTask({ subTaskId: sub._id, completed: !sub.completed }),
    })
  }
  for (const task of notes.tasks)
    add(task.dueDate, {
      key: `${task.noteId}:${task.entryId}`,
      title: task.title,
      time: task.dueTime,
      priority: task.priority,
      source: `Notes · ${task.noteTitle || 'Untitled note'}`,
      fromNotes: true,
      parent: task.parentEntryId ? task.parentTitle || 'A task' : undefined,
      done: false,
      overdue: false,
      // A Notes subtask opens on its task's page.
      link: {
        to: '/notes/$noteId/$entryId',
        params: {
          noteId: task.noteId,
          entryId: task.parentEntryId ?? task.entryId,
        },
      },
      move: (dueDate) => notes.moveToDate(task, dueDate),
      toggle: () => notes.complete(task),
    })

  // Timed ones in order, then the day's untimed ones; a task before its parts.
  for (const entries of byDate.values())
    entries.sort(
      (a, b) =>
        (a.time || '99:99').localeCompare(b.time || '99:99') ||
        Number(!!a.parent) - Number(!!b.parent),
    )

  return byDate
}

/** Runs a row's action with a toast that names it. */
export function report(
  entry: AgendaEntry,
  action: Promise<unknown>,
  success: string,
) {
  toast.promise(action, {
    loading: 'Saving…',
    success: `“${entry.title}” ${success}`,
    error: (error: Error) => error.message || 'That did not save. Try again.',
  })
}

export const moved = (dueDate: string) =>
  `moved to ${format(parseISO(dueDate), 'EEE d MMM')}`

/**
 * The due-date month beside the tasks of one day: the day under the pointer
 * (or keyboard focus) while browsing, otherwise the chosen day. Nothing
 * floats, so the list can be scrolled and acted on without it closing.
 */
export function AgendaMonthSheet({
  selected,
  onSelect,
}: {
  selected?: Date
  onSelect: (date: Date) => void
}) {
  const [month, setMonth] = useState(() =>
    startOfMonth(selected ?? new Date()),
  )
  const [hovered, setHovered] = useState<Date>()
  // A day takes the panel once the pointer rests on it, so crossing the row
  // on the way to the panel doesn't swap what it shows.
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined)
  const rest = (day: Date) => {
    clearTimeout(resting.current)
    resting.current = setTimeout(() => setHovered(day), 180)
  }
  // Picking a day shows that day.
  const selectedKey = selected ? dateKey(selected) : undefined
  useEffect(() => {
    setHovered(undefined)
  }, [selectedKey])
  useEffect(() => () => clearTimeout(resting.current), [])
  // The grid shows days of the months either side.
  const byDate = useAgenda(
    dateKey(addDays(startOfMonth(month), -7)),
    dateKey(addDays(endOfMonth(month), 14)),
  )
  const shown = hovered ?? selected ?? startOfDay(new Date())
  const entries = byDate.get(dateKey(shown)) ?? []

  return (
    <div className="flex flex-col sm:flex-row">
      <div
        className="shrink-0 sm:w-[22rem]"
        onMouseLeave={() => clearTimeout(resting.current)}
      >
        <MonthSheet
          selected={selected}
          onSelect={onSelect}
          onMonthChange={setMonth}
          decorateDay={(day, cell) => (
            <span
              key={dateKey(day)}
              className="relative flex justify-center pb-1.5"
              onMouseEnter={() => rest(day)}
              onFocus={() => setHovered(day)}
            >
              {cell}
              {byDate.has(dateKey(day)) && (
                // Something is already due that day.
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-0 left-1/2 size-1 -translate-x-1/2 rounded-full bg-primary"
                />
              )}
            </span>
          )}
        />
      </div>

      <section
        aria-label={`Due ${format(shown, 'EEEE d MMMM')}`}
        aria-live="polite"
        className="flex min-h-0 min-w-0 flex-1 flex-col border-t border-hairline sm:h-[20rem] sm:border-t-0 sm:border-l"
      >
        <div className="flex shrink-0 items-baseline justify-between gap-3 border-b border-hairline px-3 py-2">
          <span className="label-meta text-foreground">
            {format(shown, 'EEE d MMM')}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
            {entries.length
              ? `${entries.length} ${entries.length === 1 ? 'task' : 'tasks'}`
              : 'Clear'}
          </span>
        </div>
        {entries.length ? (
          // The slip's dialog locks wheel scrolling outside itself, and this
          // popover is portalled out of it, so the list scrolls itself.
          <ul
            onWheel={(event) => {
              event.currentTarget.scrollTop += event.deltaY
            }}
            className="max-h-64 min-h-0 flex-1 divide-y divide-hairline overflow-y-auto overscroll-contain sm:max-h-none"
          >
            {entries.map((entry) => (
              <AgendaRow key={entry.key} entry={entry} day={shown} />
            ))}
          </ul>
        ) : (
          <p className="px-3 py-6 text-center text-xs text-muted-foreground">
            Nothing due. Rest on a day with a dot to see what is on it.
          </p>
        )}
      </section>
    </div>
  )
}

const QUICK_ACTION =
  'rounded-sm border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-hairline-strong hover:text-foreground'

/** A day's row: tick, title (opens it), time, where it lives, quick moves. */
export function AgendaRow({
  entry,
  day,
}: {
  entry: AgendaEntry
  day: Date
}) {
  const [picking, setPicking] = useState(false)
  const moveTo = (dueDate: string) =>
    report(entry, entry.move(dueDate), moved(dueDate))
  const shift = (days: number) => moveTo(dateKey(addDays(day, days)))

  return (
    <li
      className={cn('spine py-2.5 pr-3', entry.parent ? 'pl-7' : 'pl-5')}
      style={
        { '--spine': PRIORITY_SPINE[entry.priority] } as React.CSSProperties
      }
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={entry.done}
          aria-label={`Mark ${entry.title} ${entry.done ? 'not done' : 'done'}`}
          onClick={() =>
            report(
              entry,
              entry.toggle(),
              entry.done ? 'is open again' : 'is done',
            )
          }
          className={cn(
            'mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-[4px] border transition-colors',
            entry.done
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-hairline-strong bg-surface-sunken hover:border-foreground/50',
          )}
        >
          {entry.done && <CheckIcon className="size-2.5 stroke-[3.5px]" />}
        </button>
        <Link
          {...entry.link}
          className={cn(
            'min-w-0 flex-1 text-[13px] leading-snug font-medium break-words hover:underline',
            entry.done &&
              'text-muted-foreground line-through decoration-muted-foreground/50',
          )}
        >
          {entry.title}
        </Link>
        <span
          className={cn(
            'shrink-0 font-mono text-[11px] tabular-nums',
            entry.overdue ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {entry.time || 'All day'}
        </span>
      </div>
      <p className="mt-0.5 ml-5.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground">
        {entry.parent && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <CornerDownRight className="size-3 shrink-0" />
            <span className="max-w-40 truncate">{entry.parent}</span>
            <span>·</span>
          </span>
        )}
        {entry.fromNotes && <NotebookPen className="size-3 shrink-0" />}
        <span className="max-w-48 truncate">{entry.source}</span>
        {entry.priority !== 'none' && (
          <span className="shrink-0 capitalize">· {entry.priority}</span>
        )}
        {entry.progress && (
          <span className="shrink-0 tabular-nums">
            · {entry.progress.done}/{entry.progress.total} subtasks
          </span>
        )}
        {entry.overdue && (
          <span className="shrink-0 text-destructive">· Overdue</span>
        )}
      </p>
      <div className="mt-1.5 ml-5.5 flex flex-wrap items-center gap-1">
        <button type="button" className={QUICK_ACTION} onClick={() => shift(1)}>
          +1 day
        </button>
        <button type="button" className={QUICK_ACTION} onClick={() => shift(7)}>
          +1 week
        </button>
        <button
          type="button"
          aria-expanded={picking}
          className={cn(QUICK_ACTION, 'inline-flex items-center gap-1')}
          onClick={() => setPicking(!picking)}
        >
          <CalendarDays className="size-3" />
          Move to…
        </button>
      </div>
      {picking && (
        <div className="mt-2 rounded-md border border-hairline bg-surface-sunken/60">
          <MonthSheet
            selected={day}
            onSelect={(next) => {
              setPicking(false)
              moveTo(dateKey(next))
            }}
          />
        </div>
      )}
    </li>
  )
}
