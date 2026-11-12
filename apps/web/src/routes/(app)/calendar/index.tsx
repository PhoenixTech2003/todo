import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import {
  addDays,
  addMonths,
  format,
  getISOWeek,
  isSameDay,
  isSameMonth,
  isThisWeek,
  isToday,
  parseISO,
} from 'date-fns'
import {
  CalendarDays,
  CalendarMinus,
  CheckIcon,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Grid3x3,
  Inbox,
  ListTree,
  Move,
  NotebookPen,
  Plus,
  SendHorizontal,
  Wallet,
} from 'lucide-react'
import { Fragment, createContext, useContext, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import type { ReactNode } from 'react'
import type { SubTask, Todo, TodoLocation } from '@/types/global'
import type { MoneyItem } from '@/hooks/use-money-calendar'
import type { NoteTask } from '@/hooks/use-note-calendar'
import { useLocalMutation, useLocalQuery, useNow } from '@/state/hooks'
import { CreateCalendarTaskDialog } from '@/components/app/calendar/create-calendar-task-dialog'
import { BackButton } from '@/components/app/back-button'
import { Docket, DocketEmpty } from '@/components/app/docket'
import { PRIORITY_SPINE } from '@/components/app/todos/entry-fields'
import { TodoCheckInput } from '@/components/app/todos/todo-check-input'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { useIsMobile } from '@/hooks/use-mobile'
import { useMoneyCalendar } from '@/hooks/use-money-calendar'
import { useNoteCalendar } from '@/hooks/use-note-calendar'
import { useStoredChoice } from '@/hooks/use-stored-choice'
import {
  dateKey,
  getMonthGrid,
  monthKey,
  parseCalendarDate,
  parseCalendarMonth,
} from '@/lib/calendar-month'
import { cn } from '@/lib/utils'

const calendarSearchSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
})

type CalendarTodo = Todo & { location: TodoLocation }
/** A subtask with a day of its own, and the todo it belongs to. */
type CalendarSubTask = SubTask & { parent: CalendarTodo }
/** A task waiting for its new day: the next day picked receives it. */
type Moving = { title: string; move: (dueDate: string) => Promise<unknown> }

/**
 * The row being dragged to another day. Rows set it as a drag starts; days
 * (the month's cells, the timeline's headings) take the drop and move it.
 */
const DragContext = createContext<{
  dragging: Moving | null
  setDragging: (moving: Moving | null) => void
}>({ dragging: null, setDragging: () => undefined })

/** Makes a row draggable to another day. */
function useDragRow(moving: Moving) {
  const { setDragging } = useContext(DragContext)
  return {
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', moving.title)
      setDragging(moving)
    },
    onDragEnd: () => setDragging(null),
  }
}

/** Makes an element take a dragged row: dropping moves it to `date`. */
function useDropDay(date: string) {
  const { dragging, setDragging } = useContext(DragContext)
  const [over, setOver] = useState(false)
  return {
    over: over && !!dragging,
    props: {
      onDragOver: (event: React.DragEvent) => {
        if (!dragging) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setOver(true)
      },
      onDragLeave: () => setOver(false),
      onDrop: (event: React.DragEvent) => {
        setOver(false)
        if (!dragging) return
        event.preventDefault()
        const moving = dragging
        setDragging(null)
        toast.promise(moving.move(date), {
          loading: 'Moving task…',
          success: `"${moving.title}" moved to ${format(parseISO(date), 'd MMMM')}`,
          error: (error: Error) => error.message || 'Task could not be moved.',
        })
      },
    },
  }
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export const Route = createFileRoute('/(app)/calendar/')({
  validateSearch: zodValidator(calendarSearchSchema),
  component: CalendarPage,
})

function getStatusCounts(todos: Array<CalendarTodo>) {
  return {
    pending: todos.filter((todo) => todo.status === 'pending').length,
    completed: todos.filter((todo) => todo.status === 'completed').length,
    overdue: todos.filter((todo) => todo.status === 'overdue').length,
  }
}

/**
 * The day's load, printed in the cell's left margin. Ink density is the whole
 * signal — how much is on the day, how much of it is spent — so the sheet needs
 * no legend. Only what is late takes colour.
 */
function LoadRail({ todos }: { todos: Array<CalendarTodo> }) {
  const counts = getStatusCounts(todos)
  const segments = [
    { key: 'overdue', count: counts.overdue, className: 'bg-destructive' },
    { key: 'pending', count: counts.pending, className: 'bg-foreground/50' },
    {
      key: 'completed',
      count: counts.completed,
      className: 'bg-foreground/12',
    },
  ].filter((segment) => segment.count > 0)

  if (segments.length === 0) return null

  return (
    <span
      aria-hidden
      className="absolute inset-y-2 left-0 flex w-[3px] flex-col gap-px overflow-hidden rounded-r-full"
    >
      {segments.map((segment) => (
        <span
          key={segment.key}
          className={segment.className}
          style={{ flexGrow: segment.count }}
        />
      ))}
    </span>
  )
}

/** The ledger's margin: one line number per ruled week. */
function WeekMarker({ week }: { week: Date }) {
  const current = isThisWeek(week, { weekStartsOn: 1 })

  return (
    <span
      aria-hidden
      className={cn(
        'hidden items-center justify-center border-r border-b border-hairline bg-card font-mono text-[10px] font-medium tabular-nums sm:flex',
        current ? 'text-primary' : 'text-muted-foreground/55',
      )}
    >
      {getISOWeek(week)}
    </span>
  )
}

function CalendarDay({
  day,
  month,
  selectedDate,
  todos,
  subTasks,
  noteTasks,
  moneyItems,
  onSelect,
}: {
  day: Date
  month: Date
  selectedDate: Date
  todos: Array<CalendarTodo>
  subTasks: Array<CalendarSubTask>
  noteTasks: Array<NoteTask>
  moneyItems: Array<MoneyItem>
  onSelect: (day: Date) => void
}) {
  const selected = isSameDay(day, selectedDate)
  const outside = !isSameMonth(day, month)
  const today = isToday(day)
  const counts = getStatusCounts(todos)
  const openSubTasks = subTasks.filter((sub) => !sub.completed).length
  const open =
    counts.pending +
    counts.overdue +
    openSubTasks +
    noteTasks.length +
    moneyItems.length
  const total =
    todos.length + subTasks.length + noteTasks.length + moneyItems.length
  const drop = useDropDay(dateKey(day))

  return (
    <button
      type="button"
      {...drop.props}
      onClick={() => onSelect(day)}
      aria-pressed={selected}
      aria-label={`${format(day, 'EEEE d MMMM')}, ${total} task${total === 1 ? '' : 's'}`}
      className={cn(
        'group relative flex min-w-0 flex-col overflow-hidden border-r border-b border-hairline bg-card p-2 pl-3 text-left',
        'transition-[background-color,box-shadow] duration-[var(--dur-2)] ease-[var(--ease-standard)]',
        'hover:z-10 hover:bg-accent/45 focus-visible:z-20',
        outside && 'bg-surface-sunken/55 text-muted-foreground/40',
        selected &&
          'z-10 bg-primary/[0.06] shadow-[inset_0_0_0_2px_var(--primary)] hover:bg-primary/[0.09]',
        drop.over &&
          'z-20 bg-primary/[0.12] shadow-[inset_0_0_0_2px_var(--primary)]',
      )}
    >
      <LoadRail todos={todos} />

      <span className="flex shrink-0 items-center justify-between gap-1">
        <span
          data-numeric
          className={cn(
            'flex size-[1.375rem] items-center justify-center rounded-full font-mono text-[12px] font-semibold tabular-nums',
            today && 'bg-foreground text-background',
            selected && !today && 'text-primary',
          )}
        >
          {format(day, 'd')}
        </span>
        {total > 0 && (
          <span
            data-numeric
            className={cn(
              'font-mono text-[10px] font-semibold tabular-nums',
              counts.overdue > 0
                ? 'text-destructive'
                : open > 0
                  ? 'text-foreground/70'
                  : 'text-muted-foreground/45',
            )}
          >
            {total}
          </span>
        )}
      </span>

      {total > 0 && (
        <span className="mt-1.5 hidden min-h-0 min-w-0 flex-1 flex-col gap-[3px] xl:flex">
          {todos.slice(0, 3).map((todo) => (
            <span
              key={todo._id}
              className={cn(
                'block truncate text-[10px] leading-[1.4] text-foreground/75',
                todo.status === 'completed' &&
                  'text-muted-foreground/60 line-through decoration-muted-foreground/40',
                todo.status === 'overdue' && 'text-destructive',
              )}
            >
              {todo.title}
            </span>
          ))}
          {subTasks.slice(0, Math.max(0, 3 - todos.length)).map((sub) => (
            <span
              key={sub._id}
              className={cn(
                'block truncate text-[10px] leading-[1.4] text-foreground/65',
                sub.completed &&
                  'text-muted-foreground/60 line-through decoration-muted-foreground/40',
              )}
            >
              ↳ {sub.title}
            </span>
          ))}
          {noteTasks
            .slice(0, Math.max(0, 3 - todos.length - subTasks.length))
            .map((task) => (
              <span
                key={`${task.noteId}:${task.entryId}`}
                className="block truncate text-[10px] leading-[1.4] italic text-foreground/60"
                style={
                  task.priority === 'none'
                    ? undefined
                    : { color: PRIORITY_SPINE[task.priority] }
                }
              >
                {task.parentEntryId ? '↳ ' : ''}
                {task.title}
              </span>
            ))}
          {moneyItems
            .slice(
              0,
              Math.max(
                0,
                3 - todos.length - subTasks.length - noteTasks.length,
              ),
            )
            .map((item) => (
              <span
                key={`${item.kind}:${item.id}`}
                className="block truncate text-[10px] leading-[1.4] text-foreground/60"
              >
                {item.title} {item.amount}
              </span>
            ))}
          {total > 3 && (
            <span className="label-meta block text-muted-foreground/55">
              +{total - 3}
            </span>
          )}
        </span>
      )}

      {counts.overdue > 0 && (
        <span className="sr-only">{counts.overdue} overdue</span>
      )}
    </button>
  )
}

function TaskLocation({ location }: { location: TodoLocation }) {
  if (!location.listId || !location.workspaceId) {
    return (
      <Link
        to="/inbox"
        className="inline-flex min-w-0 items-center gap-1 hover:text-foreground"
      >
        <Inbox className="size-3 shrink-0" />
        <span className="truncate">Inbox</span>
      </Link>
    )
  }

  return (
    <Link
      to="/dashboard/workspace/$workspaceId/lists/$listId/todos"
      params={{
        workspaceId: location.workspaceId,
        listId: location.listId,
      }}
      search={{}}
      className="truncate hover:text-foreground"
      title={`${location.workspaceTitle} / ${location.listTitle}`}
    >
      {location.workspaceTitle} / {location.listTitle}
    </Link>
  )
}

function CalendarTaskRow({
  todo,
  selectedDate,
  onMove,
}: {
  todo: CalendarTodo
  selectedDate: Date
  onMove: (moving: Moving) => void
}) {
  const removeFromDate = useLocalMutation('removeTodoFromDate')
  const moveToDate = useLocalMutation('moveTodoToDate')
  const navigate = useNavigate()

  const spineColor = {
    high: 'var(--destructive)',
    medium: 'var(--chart-4)',
    low: 'var(--chart-2)',
    none: 'var(--border)',
  }[todo.priority]

  const handleRemove = () => {
    const removePromise = removeFromDate({ todoId: todo._id })
    toast.promise(removePromise, {
      loading: 'Removing task from the day…',
      success: `"${todo.title}" removed from ${format(selectedDate, 'd MMMM')}`,
      error: 'Task could not be removed from the day.',
    })
  }
  const drag = useDragRow({
    title: todo.title,
    move: (dueDate) => moveToDate({ todoId: todo._id, dueDate }),
  })

  return (
    <div
      {...(todo.status !== 'completed' && drag)}
      onClick={() =>
        void navigate({ to: '/todos/$todoId', params: { todoId: todo._id } })
      }
      style={{ '--spine': spineColor } as React.CSSProperties}
      className={cn(
        'spine group grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 bg-card py-3 pr-2 pl-4 hover:bg-accent/45',
        todo.status === 'completed' && 'spine-drained',
      )}
    >
      <div className="mt-0.5" onClick={(e) => e.stopPropagation()}>
        <TodoCheckInput todo={todo} />
      </div>

      <div className="min-w-0">
        <p
          className={cn(
            'truncate text-sm font-medium',
            todo.status === 'completed' &&
              'text-muted-foreground line-through decoration-muted-foreground/50',
          )}
        >
          {todo.title}
        </p>
        <div className="mt-1 flex min-w-0 items-center gap-2 font-mono text-[10px] text-muted-foreground">
          <time dateTime={`${todo.dueDate}T${todo.dueTime ?? '00:00'}`}>
            {todo.dueTime ?? 'Any time'}
          </time>
          <span className="text-muted-foreground/30">/</span>
          <span className="min-w-0" onClick={(e) => e.stopPropagation()}>
            <TaskLocation location={todo.location} />
          </span>
        </div>
      </div>

      <div className="flex" onClick={(e) => e.stopPropagation()}>
        {todo.status !== 'completed' && (
          <MoveButton
            title={todo.title}
            onMove={() =>
              onMove({
                title: todo.title,
                move: (dueDate) => moveToDate({ todoId: todo._id, dueDate }),
              })
            }
          />
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleRemove}
              className="text-muted-foreground opacity-70 hover:text-destructive group-hover:opacity-100"
              aria-label={`Remove ${todo.title} from ${format(selectedDate, 'd MMMM')}`}
            >
              <CalendarMinus className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">Remove from this day</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

/** A subtask on its own day: ticked, moved or opened on its todo's page. */
function SubTaskCalendarRow({
  sub,
  selectedDate,
  onMove,
}: {
  sub: CalendarSubTask
  selectedDate: Date
  onMove: (moving: Moving) => void
}) {
  const toggle = useLocalMutation('toggleSubTask')
  const moveToDate = useLocalMutation('moveSubTaskToDate')
  const navigate = useNavigate()
  const moving: Moving = {
    title: sub.title,
    move: (dueDate) => moveToDate({ subTaskId: sub._id, dueDate }),
  }
  const drag = useDragRow(moving)
  const handleRemove = () =>
    toast.promise(moving.move(''), {
      loading: 'Removing subtask from the day…',
      success: `"${sub.title}" removed from ${format(selectedDate, 'd MMMM')}`,
      error: 'Subtask could not be removed from the day.',
    })

  return (
    <div
      {...(!sub.completed && drag)}
      onClick={() =>
        void navigate({ to: '/todos/$todoId', params: { todoId: sub.todoId } })
      }
      style={
        {
          '--spine': PRIORITY_SPINE[sub.priority ?? 'none'],
        } as React.CSSProperties
      }
      className={cn(
        'spine group grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 bg-card py-3 pr-2 pl-7 hover:bg-accent/45',
        sub.completed && 'spine-drained',
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={sub.completed}
        aria-label={`Mark ${sub.title} ${sub.completed ? 'not done' : 'done'}`}
        onClick={(event) => {
          event.stopPropagation()
          void toggle({ subTaskId: sub._id, completed: !sub.completed })
        }}
        className={cn(
          'mt-0.5 flex size-4 items-center justify-center rounded-[5px] border transition-colors',
          sub.completed
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-hairline-strong bg-surface-sunken shadow-inset-well',
        )}
      >
        {sub.completed && <CheckIcon className="size-3 stroke-[3.5px]" />}
      </button>

      <div className="min-w-0">
        <p
          className={cn(
            'truncate text-sm font-medium',
            sub.completed &&
              'text-muted-foreground line-through decoration-muted-foreground/50',
          )}
        >
          {sub.title}
        </p>
        <div className="mt-1 flex min-w-0 items-center gap-2 font-mono text-[10px] text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1">
            <CornerDownRight className="size-3 shrink-0" />
            <span className="max-w-36 truncate" title={sub.parent.title}>
              {sub.parent.title}
            </span>
          </span>
          <span className="text-muted-foreground/30">/</span>
          <time dateTime={`${sub.dueDate}T${sub.dueTime ?? '00:00'}`}>
            {sub.dueTime ?? 'Any time'}
          </time>
          <span className="text-muted-foreground/30">/</span>
          <span className="min-w-0" onClick={(e) => e.stopPropagation()}>
            <TaskLocation location={sub.parent.location} />
          </span>
        </div>
      </div>

      <div className="flex" onClick={(e) => e.stopPropagation()}>
        {!sub.completed && (
          <MoveButton title={sub.title} onMove={() => onMove(moving)} />
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleRemove}
              className="text-muted-foreground opacity-70 hover:text-destructive group-hover:opacity-100"
              aria-label={`Remove ${sub.title} from ${format(selectedDate, 'd MMMM')}`}
            >
              <CalendarMinus className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">Remove from this day</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

function MoveButton({ title, onMove }: { title: string; onMove: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onMove}
          className="text-muted-foreground opacity-70 hover:text-foreground group-hover:opacity-100"
          aria-label={`Move ${title} to another day`}
        >
          <Move className="size-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="left">Move to another day</TooltipContent>
    </Tooltip>
  )
}

/** A brainstorming task still in its note, which can be moved or taken off the day. */
function NoteTaskRow({
  task,
  selectedDate,
  onRemove,
  onMoveTo,
  onTransfer,
  onComplete,
  onMove,
}: {
  task: NoteTask
  selectedDate: Date
  onRemove: (task: NoteTask) => Promise<void>
  onMoveTo: (task: NoteTask, dueDate: string) => Promise<void>
  onTransfer: (task: NoteTask) => Promise<void>
  onComplete: (task: NoteTask) => Promise<void>
  onMove: (moving: Moving) => void
}) {
  const navigate = useNavigate()
  /** A subtask goes to To-do with its task, so it has no transfer of its own. */
  const isSubtask = !!task.parentEntryId
  const moving: Moving = {
    title: task.title,
    move: (dueDate) => onMoveTo(task, dueDate),
  }
  const drag = useDragRow(moving)
  const handleComplete = () =>
    toast.promise(onComplete(task), {
      loading: 'Ticking it off in Notes…',
      success: `"${task.title}" is done`,
      error: (error: Error) => error.message || 'It could not be ticked off.',
    })
  const handleRemove = () => {
    toast.promise(onRemove(task), {
      loading: 'Removing task from the day…',
      success: `"${task.title}" removed from ${format(selectedDate, 'd MMMM')}`,
      error: 'Task could not be removed from the day.',
    })
  }
  const handleTransfer = () => {
    toast.promise(onTransfer(task), {
      loading: 'Transferring from Notes…',
      success: `"${task.title}" transferred to ${task.listId ? 'To-do' : 'the inbox'}`,
      error: (error: unknown) =>
        error instanceof Error &&
        'data' in error &&
        typeof error.data === 'string'
          ? error.data
          : 'This task could not be transferred.',
    })
  }

  return (
    <div
      {...drag}
      onClick={() =>
        void navigate({
          to: '/notes/$noteId/$entryId',
          // A subtask opens on its task's page.
          params: {
            noteId: task.noteId,
            entryId: task.parentEntryId ?? task.entryId,
          },
        })
      }
      style={
        {
          '--spine': PRIORITY_SPINE[task.priority],
        } as React.CSSProperties
      }
      className={cn(
        'spine group grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 bg-card py-3 pr-2 hover:bg-accent/45',
        isSubtask ? 'pl-7' : 'pl-4',
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={false}
        aria-label={`Mark ${task.title} done in Notes`}
        title="Tick off in Notes"
        onClick={(event) => {
          event.stopPropagation()
          handleComplete()
        }}
        className="group/tick mt-0.5 flex size-4 items-center justify-center rounded-[5px] border border-hairline-strong bg-surface-sunken shadow-inset-well transition-colors hover:border-primary"
      >
        <NotebookPen
          className="size-2.5 text-muted-foreground group-hover/tick:hidden"
          aria-hidden
        />
        <CheckIcon
          className="hidden size-3 stroke-[3.5px] text-primary group-hover/tick:block"
          aria-hidden
        />
      </button>

      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{task.title}</p>
        <div className="mt-1 flex min-w-0 items-center gap-2 font-mono text-[10px] text-muted-foreground">
          {isSubtask && (
            <>
              <span className="inline-flex min-w-0 items-center gap-1">
                <CornerDownRight className="size-3 shrink-0" />
                <span className="max-w-36 truncate" title={task.parentTitle}>
                  {task.parentTitle || 'A task'}
                </span>
              </span>
              <span className="text-muted-foreground/30">/</span>
            </>
          )}
          <time dateTime={`${task.dueDate}T${task.dueTime || '00:00'}`}>
            {task.dueTime || 'Any time'}
          </time>
          <span className="text-muted-foreground/30">/</span>
          <span
            className="truncate"
            title={`Notes / ${task.noteTitle || 'Untitled'}`}
          >
            Notes / {task.noteTitle || 'Untitled'}
          </span>
        </div>
      </div>

      <div className="flex" onClick={(e) => e.stopPropagation()}>
        {/* A note that names no list sends its tasks to the inbox. */}
        {!isSubtask && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={handleTransfer}
                className="text-muted-foreground opacity-70 hover:text-foreground group-hover:opacity-100"
                aria-label={`Transfer ${task.title} to ${task.listId ? 'To-do' : 'the inbox'}`}
              >
                <SendHorizontal className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left">
              {task.listId
                ? 'Transfer to its To-do list'
                : 'Transfer to the inbox'}
            </TooltipContent>
          </Tooltip>
        )}
        <MoveButton title={task.title} onMove={() => onMove(moving)} />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleRemove}
              className="text-muted-foreground opacity-70 hover:text-destructive group-hover:opacity-100"
              aria-label={`Remove ${task.title} from ${format(selectedDate, 'd MMMM')}`}
            >
              <CalendarMinus className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">Remove from this day</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}

/** A bill or loan repayment from Money; bills that ask first can be marked paid here. */
function MoneyItemRow({
  item,
  onMarkPaid,
}: {
  item: MoneyItem
  onMarkPaid: (item: MoneyItem) => Promise<unknown>
}) {
  const payable = item.kind === 'bill' && !item.autoPost
  const handlePaid = () => {
    toast.promise(onMarkPaid(item), {
      loading: 'Marking paid in Money…',
      success: `"${item.title}" marked paid in Money`,
      error: (error: unknown) =>
        error instanceof Error &&
        'data' in error &&
        typeof error.data === 'string'
          ? error.data
          : 'Money could not mark this bill paid.',
    })
  }
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 bg-card py-3 pr-2 pl-4">
      <Wallet className="mt-0.5 size-4 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{item.title}</p>
        <div className="mt-1 flex min-w-0 items-center gap-2 font-mono text-[10px] text-muted-foreground">
          <span data-numeric>
            {item.income ? '+' : ''}
            {item.amount}
          </span>
          <span className="text-muted-foreground/30">/</span>
          <span className="truncate">
            Money /{' '}
            {item.kind === 'bill'
              ? item.autoPost
                ? 'Posts by itself'
                : 'Bill'
              : 'Loan'}
          </span>
        </div>
      </div>
      {payable && (
        <Button type="button" variant="outline" size="sm" onClick={handlePaid}>
          Mark paid
        </Button>
      )}
    </div>
  )
}

function DayAgenda({
  date,
  todos,
  subTasks,
  noteTasks,
  notes,
  moneyItems,
  onMarkPaid,
  onMove,
}: {
  date: Date
  todos: Array<CalendarTodo>
  subTasks: Array<CalendarSubTask>
  noteTasks: Array<NoteTask>
  notes: ReturnType<typeof useNoteCalendar>
  moneyItems: Array<MoneyItem>
  onMarkPaid: (item: MoneyItem) => Promise<unknown>
  onMove: (moving: Moving) => void
}) {
  const [createOpen, setCreateOpen] = useState(false)
  const counts = getStatusCounts(todos)
  const openSubTasks = subTasks.filter((sub) => !sub.completed).length
  const total =
    todos.length + subTasks.length + noteTasks.length + moneyItems.length

  return (
    <>
      {/* As tall as its tasks, down to whatever room is left: then only the tasks scroll. */}
      <Docket className="flex min-h-0 flex-col">
        <div className="relative shrink-0 overflow-hidden bg-surface-sunken p-4">
          <p className="label-meta text-muted-foreground">
            {format(date, 'MMMM yyyy')}
          </p>
          <div className="mt-2 flex items-end justify-between gap-4">
            <div className="flex items-baseline gap-3">
              <span
                data-numeric
                className="font-mono text-4xl font-semibold leading-none tracking-[-0.08em]"
              >
                {format(date, 'dd')}
              </span>
              <div>
                <h2 className="text-lg font-bold">{format(date, 'EEEE')}</h2>
                <p className="font-mono text-[10px] text-muted-foreground">
                  {total} task{total === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              Add task
            </Button>
          </div>

          {total > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-muted-foreground">
              <span data-numeric>
                {counts.pending +
                  openSubTasks +
                  noteTasks.length +
                  moneyItems.length}{' '}
                pending
              </span>
              <span data-numeric className="text-chart-3">
                {counts.completed + subTasks.length - openSubTasks} done
              </span>
              {counts.overdue > 0 && (
                <span data-numeric className="text-destructive">
                  {counts.overdue} overdue
                </span>
              )}
            </div>
          )}
        </div>

        {total === 0 ? (
          <DocketEmpty>
            No tasks are scheduled. Add one here or choose another day.
          </DocketEmpty>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto [&>*+*]:border-t [&>*+*]:border-hairline">
            {todos.map((todo) => (
              <CalendarTaskRow
                key={todo._id}
                todo={todo}
                selectedDate={date}
                onMove={onMove}
              />
            ))}
            {subTasks.map((sub) => (
              <SubTaskCalendarRow
                key={sub._id}
                sub={sub}
                selectedDate={date}
                onMove={onMove}
              />
            ))}
            {noteTasks.map((task) => (
              <NoteTaskRow
                key={`${task.noteId}:${task.entryId}`}
                task={task}
                selectedDate={date}
                onRemove={notes.removeFromDate}
                onMoveTo={notes.moveToDate}
                onTransfer={notes.transfer}
                onComplete={notes.complete}
                onMove={onMove}
              />
            ))}
            {moneyItems.map((item) => (
              <MoneyItemRow
                key={`${item.kind}:${item.id}`}
                item={item}
                onMarkPaid={onMarkPaid}
              />
            ))}
          </div>
        )}
      </Docket>

      <CreateCalendarTaskDialog
        key={dateKey(date)}
        date={date}
        open={createOpen}
        onOpenChange={setCreateOpen}
      />
    </>
  )
}

/** How far ahead of the first day the timeline reaches. */
const HORIZON_DAYS = 365

function CalendarPage() {
  // The view picked last opens the calendar next time too.
  const [view, setView] = useStoredChoice('calendar-view', [
    'month',
    'timeline',
  ])
  const [dragging, setDragging] = useState<Moving | null>(null)
  const toggle = <CalendarViewToggle view={view} onChange={setView} />
  return (
    <DragContext value={{ dragging, setDragging }}>
      {view === 'timeline' ? (
        <TimelineView toggle={toggle} />
      ) : (
        <MonthLedger toggle={toggle} />
      )}
    </DragContext>
  )
}

function CalendarViewToggle({
  view,
  onChange,
}: {
  view: 'month' | 'timeline'
  onChange: (view: 'month' | 'timeline') => void
}) {
  const options = [
    { value: 'month', label: 'Month view', icon: Grid3x3 },
    { value: 'timeline', label: 'Timeline view', icon: ListTree },
  ] as const
  return (
    <div className="mr-1 flex items-center gap-1">
      {options.map(({ value, label, icon: Icon }) => (
        <Tooltip key={value}>
          <TooltipTrigger asChild>
            <Button
              variant={view === value ? 'secondary' : 'ghost'}
              size="icon-sm"
              onClick={() => onChange(value)}
              aria-label={label}
              aria-pressed={view === value}
            >
              <Icon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}

function MonthLedger({ toggle }: { toggle: ReactNode }) {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const isMobile = useIsMobile()
  const today = useNow()
  const month = parseCalendarMonth(search.month, today)
  const { monthStart, monthEnd, weeks } = getMonthGrid(month)
  const requestedDate = parseCalendarDate(search.date)
  const selectedDate =
    requestedDate && isSameMonth(requestedDate, month)
      ? requestedDate
      : isSameMonth(today, month)
        ? today
        : monthStart
  const [mobileAgendaOpen, setMobileAgendaOpen] = useState(false)
  const [moving, setMoving] = useState<Moving | null>(null)

  const data = useLocalQuery('getTodosForDateRange', {
    startDate: dateKey(monthStart),
    endDate: dateKey(monthEnd),
  })
  const todos = data.todos
  const todosByDate = new Map<string, Array<CalendarTodo>>()
  for (const todo of todos) {
    if (!todo.dueDate) continue
    const dayTodos = todosByDate.get(todo.dueDate) ?? []
    dayTodos.push(todo)
    todosByDate.set(todo.dueDate, dayTodos)
  }

  const selectedTodos = todosByDate.get(dateKey(selectedDate)) ?? []
  const subTasks = useLocalQuery('getSubTasksForDateRange', {
    startDate: dateKey(monthStart),
    endDate: dateKey(monthEnd),
  })
  const subTasksByDate = new Map<string, Array<CalendarSubTask>>()
  for (const sub of subTasks)
    if (sub.dueDate)
      subTasksByDate.set(sub.dueDate, [
        ...(subTasksByDate.get(sub.dueDate) ?? []),
        sub,
      ])
  const selectedSubTasks = subTasksByDate.get(dateKey(selectedDate)) ?? []
  const notes = useNoteCalendar(dateKey(monthStart), dateKey(monthEnd))
  const notesByDate = new Map<string, Array<NoteTask>>()
  for (const task of notes.tasks)
    notesByDate.set(task.dueDate, [
      ...(notesByDate.get(task.dueDate) ?? []),
      task,
    ])
  const selectedNoteTasks = notesByDate.get(dateKey(selectedDate)) ?? []
  const money = useMoneyCalendar(dateKey(monthStart), dateKey(monthEnd))
  const moneyByDate = new Map<string, Array<MoneyItem>>()
  for (const item of money.items)
    moneyByDate.set(item.dueDate, [
      ...(moneyByDate.get(item.dueDate) ?? []),
      item,
    ])
  const selectedMoneyItems = moneyByDate.get(dateKey(selectedDate)) ?? []
  const monthCounts = getStatusCounts(todos)

  const startMove = (next: Moving) => {
    setMoving(next)
    // The month grid is where the new day is picked.
    setMobileAgendaOpen(false)
  }

  const selectDate = (date: Date) => {
    if (moving) {
      if (dateKey(date) < dateKey(today)) {
        toast.error('Pick today or a later day.')
        return
      }
      toast.promise(moving.move(dateKey(date)), {
        loading: 'Moving task…',
        success: `"${moving.title}" moved to ${format(date, 'd MMMM')}`,
        error: 'Task could not be moved.',
      })
      setMoving(null)
    }
    navigate({
      search: {
        month: monthKey(date),
        date: dateKey(date),
      },
      replace: true,
    })
    if (isMobile) setMobileAgendaOpen(true)
  }

  const changeMonth = (offset: number) => {
    const nextMonth = addMonths(month, offset)
    navigate({
      search: {
        month: monthKey(nextMonth),
        date: dateKey(isSameMonth(today, nextMonth) ? today : nextMonth),
      },
      replace: true,
    })
  }

  const goToToday = () => {
    navigate({
      search: {
        month: monthKey(today),
        date: dateKey(today),
      },
      replace: true,
    })
  }

  // The page is exactly as tall as its pane, so the pane never scrolls: the
  // weeks share the height left under the header, and only the day's task
  // list scrolls.
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="mb-5 flex shrink-0 flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <BackButton />
          <div className="min-w-0">
            <p className="label-meta text-muted-foreground">Month ledger</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
              {format(month, 'MMMM')}{' '}
              <span className="font-normal text-muted-foreground">
                {format(month, 'yyyy')}
              </span>
            </h1>
            <p className="mt-1 flex flex-wrap gap-x-2 font-mono text-[10px] text-muted-foreground">
              {
                <>
                  <span data-numeric>{todos.length} scheduled</span>
                  <span className="text-muted-foreground/30">/</span>
                  <span data-numeric>{monthCounts.completed} done</span>
                  {monthCounts.overdue > 0 && (
                    <>
                      <span className="text-muted-foreground/30">/</span>
                      <span data-numeric className="text-destructive">
                        {monthCounts.overdue} overdue
                      </span>
                    </>
                  )}
                </>
              }
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 self-end sm:self-auto">
          {toggle}
          <Button variant="outline" size="sm" onClick={goToToday}>
            Today
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => changeMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => changeMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </header>

      {moving && (
        <div
          role="status"
          className="mb-4 flex shrink-0 items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/[0.06] py-2 pr-2 pl-4 text-sm"
        >
          <span className="min-w-0 truncate">
            Pick a new day for <strong>{moving.title}</strong>
          </span>
          <Button variant="ghost" size="sm" onClick={() => setMoving(null)}>
            Cancel
          </Button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section
          aria-label={`${format(month, 'MMMM yyyy')} calendar`}
          className="edge-lit min-h-0 min-w-0 overflow-hidden rounded-lg border border-hairline bg-card shadow-elev-2"
        >
          {/* One sheet: a week-number margin, then seven ruled columns. Rows
              share whatever height the pane has left, so the month always
              fits; each day clips the previews it has no room for. */}
          <div
            className="grid h-full grid-cols-7 border-l border-t border-hairline sm:grid-cols-[2.25rem_repeat(7,minmax(0,1fr))]"
            style={{
              gridTemplateRows: `auto repeat(${weeks.length}, minmax(2.75rem, 1fr))`,
            }}
          >
            <div className="label-meta hidden border-r border-b border-hairline bg-surface-sunken py-2 text-center text-muted-foreground/50 sm:block">
              Wk
            </div>
            {weekdays.map((weekday) => (
              <div
                key={weekday}
                className="label-meta border-r border-b border-hairline bg-surface-sunken py-2 text-center text-muted-foreground"
              >
                <span className="hidden sm:inline">{weekday}</span>
                <span className="sm:hidden">{weekday[0]}</span>
              </div>
            ))}
            {weeks.map((week) => (
              <Fragment key={dateKey(week[0])}>
                <WeekMarker week={week[0]} />
                {week.map((day) => (
                  <CalendarDay
                    key={dateKey(day)}
                    day={day}
                    month={month}
                    selectedDate={selectedDate}
                    todos={todosByDate.get(dateKey(day)) ?? []}
                    subTasks={subTasksByDate.get(dateKey(day)) ?? []}
                    noteTasks={notesByDate.get(dateKey(day)) ?? []}
                    moneyItems={moneyByDate.get(dateKey(day)) ?? []}
                    onSelect={selectDate}
                  />
                ))}
              </Fragment>
            ))}
          </div>
        </section>

        <aside
          aria-label={`Tasks for ${format(selectedDate, 'EEEE d MMMM')}`}
          aria-live="polite"
          className="relative hidden min-w-0 lg:block"
        >
          {/* Out of the flow, so a long day never makes the page taller than the month. */}
          <div className="absolute inset-0 flex flex-col">
            <DayAgenda
              date={selectedDate}
              todos={selectedTodos}
              subTasks={selectedSubTasks}
              noteTasks={selectedNoteTasks}
              notes={notes}
              moneyItems={selectedMoneyItems}
              onMarkPaid={money.markPaid}
              onMove={startMove}
            />
          </div>
        </aside>
      </div>

      <Dialog open={mobileAgendaOpen} onOpenChange={setMobileAgendaOpen}>
        <DialogContent className="flex max-h-[88vh] flex-col overflow-hidden p-0 lg:hidden">
          <DialogTitle className="sr-only">
            Tasks for {format(selectedDate, 'EEEE d MMMM')}
          </DialogTitle>
          <DayAgenda
            date={selectedDate}
            todos={selectedTodos}
            subTasks={selectedSubTasks}
            noteTasks={selectedNoteTasks}
            notes={notes}
            moneyItems={selectedMoneyItems}
            onMarkPaid={money.markPaid}
            onMove={startMove}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

type TimelineDay = {
  date: string
  todos: Array<CalendarTodo>
  subTasks: Array<CalendarSubTask>
  notes: Array<NoteTask>
  money: Array<MoneyItem>
}

/**
 * The days ahead as one timeline, as on mobile: a rail runs down the left with
 * a bubble at each date, and each date heading pins to the top while its
 * tasks scroll by. "Go to a date" starts the timeline from any day.
 */
function TimelineView({ toggle }: { toggle: ReactNode }) {
  const today = dateKey(useNow())
  // The first day on the timeline: today, or the day picked.
  const [from, setFrom] = useState(today)
  const to = dateKey(addDays(parseISO(from), HORIZON_DAYS))
  const [dialog, setDialog] = useState<
    { kind: 'jump' } | { kind: 'move'; moving: Moving } | null
  >(null)
  const [creating, setCreating] = useState<string | null>(null)

  const { todos } = useLocalQuery('getTodosForDateRange', {
    startDate: from,
    endDate: to,
  })
  const subTasks = useLocalQuery('getSubTasksForDateRange', {
    startDate: from,
    endDate: to,
  })
  const notes = useNoteCalendar(from, to)
  const money = useMoneyCalendar(from, to)

  const byDay = new Map<string, TimelineDay>()
  const dayOf = (date: string) => {
    const day = byDay.get(date) ?? {
      date,
      todos: [],
      subTasks: [],
      notes: [],
      money: [],
    }
    byDay.set(date, day)
    return day
  }
  dayOf(from)
  for (const todo of todos)
    if (todo.dueDate) dayOf(todo.dueDate).todos.push(todo)
  for (const sub of subTasks)
    if (sub.dueDate) dayOf(sub.dueDate).subTasks.push(sub)
  for (const task of notes.tasks) dayOf(task.dueDate).notes.push(task)
  for (const item of money.items) dayOf(item.dueDate).money.push(item)
  const days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))

  const pick = (date: Date | undefined) => {
    const current = dialog
    setDialog(null)
    if (!date) return
    const key = dateKey(date)
    if (current?.kind === 'jump') return setFrom(key)
    if (current?.kind !== 'move') return
    toast.promise(current.moving.move(key), {
      loading: 'Moving task…',
      success: `"${current.moving.title}" moved to ${format(date, 'd MMMM')}`,
      error: 'Task could not be moved.',
    })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="mb-5 flex shrink-0 flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <BackButton />
          <div className="min-w-0">
            <p className="label-meta text-muted-foreground">Timeline</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
              {from === today ? 'From today' : format(parseISO(from), 'd MMMM')}{' '}
              <span className="font-normal text-muted-foreground">
                {format(parseISO(from), 'yyyy')}
              </span>
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-1 self-end sm:self-auto">
          {toggle}
          {from !== today && (
            <Button variant="outline" size="sm" onClick={() => setFrom(today)}>
              Back to today
            </Button>
          )}
          <Button size="sm" onClick={() => setDialog({ kind: 'jump' })}>
            <CalendarDays className="size-4" />
            Go to a date
          </Button>
        </div>
      </header>

      <div
        // A new first day starts the timeline from its top.
        key={from}
        className="min-h-0 flex-1 overflow-y-auto pb-16"
      >
        {days.map((day, index) => (
          <section
            key={day.date}
            aria-label={format(parseISO(day.date), 'EEEE d MMMM')}
          >
            <DayHeading
              date={day.date}
              today={today}
              count={
                day.todos.length +
                day.subTasks.length +
                day.notes.length +
                day.money.length
              }
              first={index === 0}
              onAdd={() => setCreating(day.date)}
            />
            <TimelineRows
              day={day}
              notes={notes}
              onMarkPaid={money.markPaid}
              onMove={(moving) => setDialog({ kind: 'move', moving })}
            />
          </section>
        ))}
      </div>

      <Dialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent className="w-auto p-4">
          <DialogTitle>
            {dialog?.kind === 'move'
              ? `Move “${dialog.moving.title}” to…`
              : 'Go to a date'}
          </DialogTitle>
          <Calendar
            mode="single"
            selected={parseISO(from)}
            defaultMonth={parseISO(from)}
            onSelect={pick}
            disabled={
              dialog?.kind === 'move' ? { before: parseISO(today) } : undefined
            }
            modifiers={{
              marked: days.slice(1).map((day) => parseISO(day.date)),
            }}
            modifiersClassNames={{
              marked:
                'font-bold underline decoration-primary underline-offset-4',
            }}
          />
        </DialogContent>
      </Dialog>

      {creating && (
        <CreateCalendarTaskDialog
          key={creating}
          date={parseISO(creating)}
          open
          onOpenChange={(open) => !open && setCreating(null)}
        />
      )}
    </div>
  )
}

/** The rail's column: the line that joins one day to the next. */
const RAIL = 'flex w-7 shrink-0 flex-col items-center'

/** A row of the timeline, with the rail running past it on the left. */
function Railed({ children }: { children: ReactNode }) {
  return (
    <div className="flex">
      <div className={RAIL}>
        <div className="w-0.5 flex-1 bg-border" />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

/** A date on the timeline: its bubble sits on the rail, and the heading pins to the top. */
function DayHeading({
  date,
  today,
  count,
  first,
  onAdd,
}: {
  date: string
  today: string
  count: number
  /** The rail starts at the first day's bubble. */
  first: boolean
  onAdd: () => void
}) {
  const day = parseISO(date)
  const onToday = date === today
  const drop = useDropDay(date)
  const relative = onToday
    ? 'Today'
    : date === dateKey(addDays(parseISO(today), 1))
      ? 'Tomorrow'
      : null
  return (
    <div
      {...drop.props}
      className={cn(
        'sticky top-0 z-10 flex items-stretch bg-background transition-colors',
        drop.over && 'bg-primary/[0.08]',
      )}
    >
      <div className={RAIL}>
        <div
          className={cn(
            'h-[26px] w-0.5',
            first ? 'bg-transparent' : 'bg-border',
          )}
        />
        <div
          className={cn(
            'size-3.5 shrink-0 rounded-full border-2',
            date < today ? 'border-muted-foreground' : 'border-primary',
            onToday ? 'bg-primary' : 'bg-background',
          )}
        />
        <div className="w-0.5 flex-1 bg-border" />
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-3 pt-4 pr-3 pb-3 pl-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold">
            {relative ?? format(day, 'EEEE d MMMM')}
          </h2>
          <p className="font-mono text-[11px] text-muted-foreground">
            {relative ? format(day, 'EEEE d MMMM') : format(day, 'yyyy')}
            {count > 0 ? ` · ${count} ${count === 1 ? 'task' : 'tasks'}` : ''}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onAdd}
          aria-label={`Add a todo on ${format(day, 'EEEE d MMMM')}`}
          className="rounded-xl bg-primary/10 text-primary hover:bg-primary/15"
        >
          <Plus className="size-4" />
        </Button>
      </div>
    </div>
  )
}

/** One day's tasks: its todos, then its Notes and Money tasks, labelled once there is more than one kind. */
function TimelineRows({
  day,
  notes,
  onMarkPaid,
  onMove,
}: {
  day: TimelineDay
  notes: ReturnType<typeof useNoteCalendar>
  onMarkPaid: (item: MoneyItem) => Promise<unknown>
  onMove: (moving: Moving) => void
}) {
  const date = parseISO(day.date)
  const total =
    day.todos.length + day.subTasks.length + day.notes.length + day.money.length
  if (total === 0)
    return (
      <Railed>
        <p className="px-3 pb-5 text-[13px] text-muted-foreground">
          Nothing due. Click + to plan something.
        </p>
      </Railed>
    )
  const groups = [
    {
      label: 'To-do',
      count: day.todos.length + day.subTasks.length,
      // Todos alone need no label, as on mobile.
      labelled: day.notes.length > 0,
      rows: [
        ...day.todos.map((todo) => (
          <CalendarTaskRow
            key={todo._id}
            todo={todo}
            selectedDate={date}
            onMove={onMove}
          />
        )),
        ...day.subTasks.map((sub) => (
          <SubTaskCalendarRow
            key={sub._id}
            sub={sub}
            selectedDate={date}
            onMove={onMove}
          />
        )),
      ],
    },
    {
      label: 'From Notes',
      count: day.notes.length,
      labelled: true,
      rows: day.notes.map((task) => (
        <NoteTaskRow
          key={`${task.noteId}:${task.entryId}`}
          task={task}
          selectedDate={date}
          onRemove={notes.removeFromDate}
          onMoveTo={notes.moveToDate}
          onTransfer={notes.transfer}
          onComplete={notes.complete}
          onMove={onMove}
        />
      )),
    },
    {
      label: 'From Money',
      count: day.money.length,
      labelled: true,
      rows: day.money.map((item) => (
        <MoneyItemRow
          key={`${item.kind}:${item.id}`}
          item={item}
          onMarkPaid={onMarkPaid}
        />
      )),
    },
  ].filter((group) => group.count > 0)

  return (
    <Railed>
      <div className="space-y-3 px-3 pb-5">
        {groups.map((group) => (
          <div key={group.label}>
            {group.labelled && (
              <div className="label-meta flex items-center justify-between pb-2 text-muted-foreground">
                <span>{group.label}</span>
                <span data-numeric>{group.count}</span>
              </div>
            )}
            <div className="overflow-hidden rounded-lg border border-hairline [&>*+*]:border-t [&>*+*]:border-hairline">
              {group.rows}
            </div>
          </div>
        ))}
      </div>
    </Railed>
  )
}
