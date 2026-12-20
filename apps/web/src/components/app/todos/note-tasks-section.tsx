import {
  CheckIcon,
  ListChecks,
  NotebookPen,
  SendHorizontal,
} from 'lucide-react'
import { usePages } from '@todo/backend/paging'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Docket, DocketHeader, DocketRow } from '../docket'
import { PaginationController } from '../pagination-controller'
import { DuePill, Meta, MetaLine, PRIORITY_RING, PriorityMeta } from './task-row'
import type {
  NoteListTask,
  useNoteListTasks,
} from '@/hooks/use-note-list-tasks'
import { cn } from '@/lib/utils'
import { useLocalQuery } from '@/state/hooks'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

interface NoteTaskFilters {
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
  { priority, status, dueDate }: NoteTaskFilters,
) {
  return (
    tasks
      .filter(
        (task) =>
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
  const page = usePages(shown,[listId,filters])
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
      {page.visible.map((task) => (
        <NoteTaskRow
          key={`${task.noteId}:${task.entryId}`}
          task={task}
          place={placeOf(task)}
          onToggle={handleToggle}
          onTransfer={handleTransfer}
        />
      ))}
      <PaginationController page={page.controls} label="Notes tasks" />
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
  const navigate = useNavigate()
  return (
    <DocketRow
      onClick={() =>
        void navigate({
          to: '/notes/$noteId/$entryId',
          params: { noteId: task.noteId, entryId: task.entryId },
        })
      }
      className="cursor-pointer bg-card px-4 transition-colors hover:bg-muted/50"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onToggle(task)
        }}
        className={cn(
          'relative mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px]',
          'transition-[background-color,border-color] duration-[var(--dur-2)] active:scale-95',
          task.completed
            ? 'border-primary bg-primary'
            : PRIORITY_RING[task.priority],
        )}
        aria-pressed={task.completed}
        aria-label={`Mark ${task.title} ${task.completed ? 'not done' : 'done'} in Notes`}
      >
        {task.completed && (
          <CheckIcon className="size-2.5 stroke-[4px] text-primary-foreground" />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start gap-3">
          <h3
            className={cn(
              'min-w-0 flex-1 text-[14.5px] leading-snug font-medium [overflow-wrap:anywhere]',
              task.completed &&
                'text-muted-foreground line-through decoration-muted-foreground/50',
            )}
          >
            {task.title}
          </h3>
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
          <DuePill
            dueDate={task.dueDate}
            dueTime={task.dueTime}
            status={task.completed ? 'completed' : undefined}
            className="-my-0.5"
          />
        </div>
        <MetaLine>
          <PriorityMeta priority={task.priority} />
          <Meta icon={NotebookPen}>
            {task.noteTitle || 'Untitled'} · not transferred
          </Meta>
          {task.subtasks > 0 && <Meta icon={ListChecks}>{task.subtasks}</Meta>}
        </MetaLine>
      </div>
    </DocketRow>
  )
}
