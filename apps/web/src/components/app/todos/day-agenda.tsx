import { useState } from 'react'
import { addDays, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { CalendarDays, NotebookPen } from 'lucide-react'
import { toast } from 'sonner'
import { MonthSheet } from './date-leaf'
import { PRIORITY_SPINE } from './entry-fields'
import type { ReactElement } from 'react'
import type { Priority } from './entry-fields'
import type { NoteTask } from '@/hooks/use-note-calendar'
import type { Todo } from '@/types/global'
import { useNoteCalendar } from '@/hooks/use-note-calendar'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { dateKey } from '@/lib/calendar-month'
import { cn } from '@/lib/utils'
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card'

/**
 * ── What else is on that day ──
 *
 * The due-date month, with every day that already has work marked. Hovering
 * a marked day shows its todos and its Notes brainstorming tasks, each with
 * enough to recognise it and quick moves to another day.
 */

type AgendaItem =
  | { kind: 'todo'; key: string; todo: Todo; time: string }
  | { kind: 'note'; key: string; task: NoteTask; time: string }

/** Todos and Notes tasks due in the weeks around `month`, by day. */
function useMonthAgenda(month: Date) {
  // The grid shows days of the months either side.
  const from = dateKey(addDays(startOfMonth(month), -7))
  const to = dateKey(addDays(endOfMonth(month), 14))
  const { todos } = useLocalQuery('getTodosForDateRange', {
    startDate: from,
    endDate: to,
  })
  const notes = useNoteCalendar(from, to)
  const moveTodo = useLocalMutation('moveTodoToDate')

  const byDate = new Map<string, Array<AgendaItem>>()
  const add = (date: string, item: AgendaItem) =>
    byDate.set(date, [...(byDate.get(date) ?? []), item])
  for (const todo of todos)
    if (todo.dueDate)
      add(todo.dueDate, {
        kind: 'todo',
        key: todo._id,
        todo,
        time: todo.dueTime ?? '',
      })
  for (const task of notes.tasks)
    add(task.dueDate, {
      kind: 'note',
      key: `${task.noteId}:${task.entryId}`,
      task,
      time: task.dueTime,
    })
  // Timed ones in order, then the day's untimed ones.
  for (const items of byDate.values())
    items.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'))

  const move = (item: AgendaItem, dueDate: string) => {
    const title = item.kind === 'todo' ? item.todo.title : item.task.title
    const done: Promise<unknown> =
      item.kind === 'todo'
        ? moveTodo({ todoId: item.todo._id, dueDate })
        : notes.moveToDate(item.task, dueDate)
    toast.promise(done, {
      loading: 'Moving…',
      success: `“${title}” moved to ${format(parseISO(dueDate), 'EEE d MMM')}`,
      error: (error: Error) => error.message || 'It could not be moved.',
    })
  }

  return { byDate, move }
}

/** The due-date month with each day's tasks a hover away. */
export function AgendaMonthSheet({
  selected,
  onSelect,
}: {
  selected?: Date
  onSelect: (date: Date) => void
}) {
  const [month, setMonth] = useState(() => startOfMonth(selected ?? new Date()))
  const { byDate, move } = useMonthAgenda(month)

  return (
    <MonthSheet
      selected={selected}
      onSelect={onSelect}
      onMonthChange={setMonth}
      decorateDay={(day, cell) => {
        const items = byDate.get(dateKey(day))
        if (!items?.length) return cell
        return (
          <DayHoverCard
            key={dateKey(day)}
            day={day}
            items={items}
            move={move}
            cell={cell}
          />
        )
      }}
    />
  )
}

function DayHoverCard({
  day,
  items,
  move,
  cell,
}: {
  day: Date
  items: Array<AgendaItem>
  move: (item: AgendaItem, dueDate: string) => void
  cell: ReactElement
}) {
  return (
    <HoverCard openDelay={250} closeDelay={120}>
      {/* The day keeps its button; a dot beneath says something is due. */}
      <span className="relative flex justify-center">
        <HoverCardTrigger asChild>{cell}</HoverCardTrigger>
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-0 size-1 rounded-full bg-primary"
        />
      </span>
      <HoverCardContent
        side="right"
        align="start"
        collisionPadding={12}
        className="edge-lit flex max-h-[min(26rem,70vh)] w-80 flex-col rounded-lg border-hairline bg-card p-0 shadow-elev-3"
      >
        <div className="flex shrink-0 items-baseline justify-between gap-3 border-b border-hairline bg-surface-sunken px-4 py-2">
          <span className="label-meta text-foreground">
            {format(day, 'EEEE d MMM')}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
            {items.length} {items.length === 1 ? 'task' : 'tasks'}
          </span>
        </div>
        {/* The slip's dialog locks wheel scrolling outside itself, and this
            card is portalled out of it, so the list scrolls itself. */}
        <ul
          onWheel={(event) => {
            event.currentTarget.scrollTop += event.deltaY
          }}
          className="min-h-0 flex-1 divide-y divide-hairline overflow-y-auto overscroll-contain"
        >
          {items.map((item) => (
            <AgendaRow key={item.key} item={item} day={day} move={move} />
          ))}
        </ul>
      </HoverCardContent>
    </HoverCard>
  )
}

const QUICK_ACTION =
  'rounded-sm border border-hairline px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-hairline-strong hover:text-foreground'

function AgendaRow({
  item,
  day,
  move,
}: {
  item: AgendaItem
  day: Date
  move: (item: AgendaItem, dueDate: string) => void
}) {
  const [picking, setPicking] = useState(false)
  const todo = item.kind === 'todo' ? item.todo : undefined
  const title = todo ? todo.title : item.kind === 'note' ? item.task.title : ''
  const priority: Priority =
    (todo
      ? todo.priority
      : item.kind === 'note'
        ? item.task.priority
        : undefined) ?? 'none'
  const done = todo?.status === 'completed'
  const overdue = todo?.status === 'overdue'
  const source = todo
    ? todo.location?.listTitle
      ? `${todo.location.workspaceTitle} / ${todo.location.listTitle}`
      : 'Inbox'
    : item.kind === 'note'
      ? item.task.noteTitle || 'Untitled note'
      : ''
  const shift = (days: number) => move(item, dateKey(addDays(day, days)))

  return (
    <li
      className="spine py-2.5 pr-3 pl-5"
      style={{ '--spine': PRIORITY_SPINE[priority] } as React.CSSProperties}
    >
      <div className="flex items-start gap-2">
        <p
          className={cn(
            'min-w-0 flex-1 text-[13px] leading-snug font-medium break-words',
            done &&
              'text-muted-foreground line-through decoration-muted-foreground/50',
          )}
        >
          {title}
        </p>
        <span
          className={cn(
            'shrink-0 font-mono text-[11px] tabular-nums',
            overdue ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {item.time || 'All day'}
        </span>
      </div>
      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
        {item.kind === 'note' ? (
          <NotebookPen className="size-3 shrink-0" />
        ) : null}
        <span className="truncate">
          {item.kind === 'note' ? `Notes · ${source}` : source}
        </span>
        {priority !== 'none' && (
          <span className="shrink-0 capitalize">· {priority}</span>
        )}
        {todo && todo.subTasks.total > 0 && (
          <span className="shrink-0 tabular-nums">
            · {todo.subTasks.done}/{todo.subTasks.total} subtasks
          </span>
        )}
        {done && <span className="shrink-0">· Done</span>}
        {overdue && (
          <span className="shrink-0 text-destructive">· Overdue</span>
        )}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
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
              move(item, dateKey(next))
            }}
          />
        </div>
      )}
    </li>
  )
}
