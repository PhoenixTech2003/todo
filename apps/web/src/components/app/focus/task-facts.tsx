import { ListChecks, NotebookPen, Repeat } from 'lucide-react'
import { describeRecurrence } from '@todo/backend/convex/todos/recurrence'
import type { SubTask, Todo, TodoLocation } from '@/types/global'
import { useFromNotes } from '@/hooks/use-note-list-tasks'
import { gutterInk, gutterTime } from '@/lib/todo-time'
import { cn } from '@/lib/utils'

const chip =
  'flex min-w-0 items-center gap-1 rounded-sm border border-hairline bg-surface-sunken px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground'

/** What a task's row says elsewhere in the app, for the timer's task lists. */
export function TaskFacts({
  todo,
  showLocation,
}: {
  todo: Todo & { location?: TodoLocation }
  showLocation?: boolean
}) {
  const fromNotes = useFromNotes()(todo)
  const due = gutterTime(todo.dueDate, todo.dueTime, todo.status)
  const { location } = todo
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {todo.priority !== 'none' && (
        <span className={cn(chip, 'capitalize')}>{todo.priority} priority</span>
      )}
      {showLocation && location && (
        <span className={chip}>
          <span className="truncate">
            {location.listId
              ? `${location.workspaceTitle} / ${location.listTitle}`
              : 'Inbox'}
          </span>
        </span>
      )}
      {todo.subTasks.total > 0 && (
        <span
          className={chip}
          aria-label={`${todo.subTasks.done} of ${todo.subTasks.total} subtasks done`}
        >
          <ListChecks className="size-3" />
          {todo.subTasks.done}/{todo.subTasks.total}
        </span>
      )}
      {todo.recurrence && (
        <span className={chip}>
          <Repeat className="size-3" />
          <span className="truncate">
            {describeRecurrence(todo.recurrence)}
          </span>
        </span>
      )}
      {fromNotes && (
        <span className={chip}>
          <NotebookPen className="size-3" />
          From Notes
        </span>
      )}
      {todo.dueDate && (
        <span
          data-numeric
          title={due.long}
          className={cn(
            'font-mono text-[11px] font-semibold',
            gutterInk[due.tone],
          )}
        >
          {due.short}
        </span>
      )}
    </span>
  )
}

/** A subtask's facts: its priority, the task it's part of and its due time. */
export function SubTaskFacts({
  subtask,
}: {
  subtask: SubTask & { parent: Todo }
}) {
  const due = gutterTime(subtask.dueDate, subtask.dueTime)
  const priority = subtask.priority ?? 'none'
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {priority !== 'none' && (
        <span className={cn(chip, 'capitalize')}>{priority} priority</span>
      )}
      <span className={chip}>
        <ListChecks className="size-3" />
        <span className="truncate">Part of {subtask.parent.title}</span>
      </span>
      {subtask.dueDate && (
        <span
          data-numeric
          title={due.long}
          className={cn(
            'font-mono text-[11px] font-semibold',
            gutterInk[due.tone],
          )}
        >
          {due.short}
        </span>
      )}
    </span>
  )
}
