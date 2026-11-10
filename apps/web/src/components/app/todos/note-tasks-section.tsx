import {
  CheckIcon,
  ListChecks,
  NotebookPen,
  SendHorizontal,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Docket, DocketHeader, DocketRow, GUTTER } from '../docket'
import { PaginationController } from '../pagination-controller'
import { PRIORITY_SPINE } from './entry-fields'
import type {
  NoteListTask,
  useNoteListTasks,
} from '@/hooks/use-note-list-tasks'
import { cn } from '@/lib/utils'
import { useLocalQuery } from '@/state/hooks'
import { gutterInk, gutterTime } from '@/lib/todo-time'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

interface NoteTaskFilters {
  searchTerm?: string
  priority?: string
  /** Only tasks due that day, for the Today page. */
  dueDate?: string
  status?: string
}

interface NoteTasksSectionProps extends NoteTaskFilters {
  /** Left out for the inbox, which shows every task not yet transferred. */
  listId?: string
  notes: ReturnType<typeof useNoteListTasks>
}

/** The tasks the section shows under the page's filters, open ones first. */
export function shownNoteTasks(
  tasks: Array<NoteListTask>,
  { searchTerm, priority, status, dueDate }: NoteTaskFilters,
) {
  const term = searchTerm?.trim().toLowerCase()
  return (
    tasks
      .filter(
        (task) =>
          (!term || task.title.toLowerCase().includes(term)) &&
          (!priority || priority === 'all' || task.priority === priority) &&
          (!dueDate || task.dueDate === dueDate) &&
          (status === 'pending'
            ? !task.completed
            : status === 'completed'
              ? task.completed
              : status !== 'overdue'),
      )
      // Open tasks first, the way the sections below run.
      .sort((a, b) => Number(a.completed) - Number(b.completed))
  )
}

const PAGE_SIZE = 6

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && 'data' in error && typeof error.data === 'string'
    ? error.data
    : fallback

/**
 * Brainstorming tasks whose note sends them to this list (or all of them, for
 * the inbox, or those due today for Today), still in Notes. Each can be ticked off in its note or
 * transferred here as a todo.
 */
export function NoteTasksSection({
  listId,
  notes,
  ...filters
}: NoteTasksSectionProps) {
  const { tasks, toggle, transfer } = notes
  const lists = useLocalQuery('GetUserListsForMove', { searchTerm: undefined })
  // From the inbox a task goes to its note's list, or stays in the inbox.
  const placeOf = (task: NoteListTask) =>
    !task.listId
      ? 'the inbox'
      : listId
        ? 'this list'
        : (lists.find((list) => list._id === task.listId)?.title ?? 'its list')
  const shown = shownNoteTasks(tasks, filters)
  // A page at a time, like the sheets beside it; a new search starts over.
  const filterKey = JSON.stringify(filters)
  const [page, setPage] = useState({ key: filterKey, count: PAGE_SIZE })
  const count = page.key === filterKey ? page.count : PAGE_SIZE

  if (!shown.length) return null

  const handleToggle = (task: NoteListTask) =>
    toggle(task).catch((error: unknown) =>
      toast.error(errorMessage(error, 'Notes could not update this task.')),
    )
  const handleTransfer = (task: NoteListTask) =>
    toast.promise(transfer(task), {
      loading: 'Transferring from Notes…',
      success: `"${task.title}" transferred to ${placeOf(task)}`,
      error: (error: unknown) =>
        errorMessage(error, 'This task could not be transferred.'),
    })

  return (
    <Docket className="mb-4">
      <DocketHeader label="From Notes" count={shown.length} />
      {shown.slice(0, count).map((task) => (
        <NoteTaskRow
          key={`${task.noteId}:${task.entryId}`}
          task={task}
          place={placeOf(task)}
          onToggle={handleToggle}
          onTransfer={handleTransfer}
        />
      ))}
      <PaginationController
        status={shown.length > count ? 'CanLoadMore' : 'Exhausted'}
        loadMore={(n) => setPage({ key: filterKey, count: count + n })}
        resultsCount={Math.min(count, shown.length)}
        label="Notes tasks"
        initialNumItems={PAGE_SIZE}
      />
    </Docket>
  )
}

function NoteTaskRow({
  task,
  place,
  onToggle,
  onTransfer,
}: {
  task: NoteListTask
  place: string
  onToggle: (task: NoteListTask) => void
  onTransfer: (task: NoteListTask) => void
}) {
  const due = gutterTime(task.dueDate, task.dueTime)
  const navigate = useNavigate()
  return (
    <DocketRow
      onClick={() =>
        void navigate({
          to: '/notes/$noteId/$entryId',
          params: { noteId: task.noteId, entryId: task.entryId },
        })
      }
      style={
        { '--spine': PRIORITY_SPINE[task.priority] } as React.CSSProperties
      }
      className={cn(
        'spine cursor-pointer bg-card hover:bg-accent/45',
        task.completed && 'spine-drained',
      )}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onToggle(task)
        }}
        className={cn(
          'mt-px relative flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border',
          'transition-[background-color,border-color] duration-[var(--dur-2)] ease-[var(--ease-out)] active:scale-95',
          task.completed
            ? 'border-primary bg-primary'
            : 'border-hairline-strong bg-surface-sunken shadow-inset-well hover:border-primary/70 hover:bg-primary/5',
        )}
        aria-pressed={task.completed}
        aria-label={`Mark ${task.title} ${task.completed ? 'not done' : 'done'} in Notes`}
      >
        {task.completed && (
          <CheckIcon className="h-3 w-3 text-primary-foreground stroke-[3.5px]" />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3
          className={cn(
            'text-sm leading-snug font-medium',
            task.completed &&
              'text-muted-foreground line-through decoration-muted-foreground/50',
          )}
        >
          {task.title}
        </h3>
        <div className="flex min-w-0 flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1.5 rounded-sm border border-hairline bg-surface-sunken px-1.5 py-0.5">
            <NotebookPen className="size-3 shrink-0" aria-hidden />
            Not transferred
          </span>
          {task.priority !== 'none' && (
            <span className="flex items-center gap-1.5 uppercase tracking-[0.15em]">
              <span
                className="size-1.5 rounded-full"
                style={{ background: PRIORITY_SPINE[task.priority] }}
              />
              {task.priority} priority
            </span>
          )}
          <span
            className="min-w-0 truncate"
            title={`Notes / ${task.noteTitle || 'Untitled'}`}
          >
            Notes / {task.noteTitle || 'Untitled'}
          </span>
          {task.subtasks > 0 && (
            <span className="flex items-center gap-1">
              <ListChecks className="size-3" aria-hidden />
              {task.subtasks}
            </span>
          )}
        </div>
      </div>

      {!task.completed && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={(e) => {
                e.stopPropagation()
                onTransfer(task)
              }}
              className="-my-1 text-muted-foreground opacity-70 hover:text-foreground group-hover:opacity-100"
              aria-label={`Transfer ${task.title} to ${place}`}
            >
              <SendHorizontal className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="left">Transfer to {place}</TooltipContent>
        </Tooltip>
      )}

      <span
        data-numeric
        title={due.long}
        className={cn(
          'mt-0.5 font-mono text-[11px] leading-5 font-semibold',
          GUTTER,
          task.completed ? 'text-muted-foreground/40' : gutterInk[due.tone],
        )}
      >
        {due.short}
      </span>
    </DocketRow>
  )
}
