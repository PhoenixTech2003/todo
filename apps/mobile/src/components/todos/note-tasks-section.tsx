import { ListChecks, NotebookPen, SendHorizontal } from 'lucide-react-native'
import { Checkbox, Docket, DocketHeader, IconButton } from '@/components/ui'
import { gutterTime } from '@/lib/todo-time'
import { priorityColor, useTheme } from '@/lib/theme'
import { showToast } from '@/state/ui'
import { PriorityChip, TaskCard, TaskChip } from './todo-row'
import { useNoteListTasks } from './use-note-list-tasks'
import type { NoteListTask } from './use-note-list-tasks'
import type { StatusFilter } from './filters'

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && 'data' in error && typeof error.data === 'string'
    ? error.data
    : fallback

/**
 * Brainstorming tasks whose note sends them to this list (or names none, for
 * the inbox), still in Notes. Each can be ticked off in its note or
 * transferred here as a todo.
 */
export function NoteTasksSection({
  listId,
  searchTerm,
  priority,
  status,
}: {
  /** Empty for the inbox, which takes tasks from notes that name no list. */
  listId: string
  searchTerm?: string
  priority?: string
  status: StatusFilter
}) {
  const { tasks, toggle, transfer } = useNoteListTasks(listId)
  const place = listId ? 'this list' : 'the inbox'
  const term = searchTerm?.toLowerCase()
  const shown = tasks
    .filter(
      (task) =>
        (!term || task.title.toLowerCase().includes(term)) &&
        (!priority || task.priority === priority) &&
        (status === 'pending'
          ? !task.completed
          : status === 'completed'
            ? task.completed
            : status !== 'overdue'),
    )
    // Open tasks first, the way the sections below run.
    .sort((a, b) => Number(a.completed) - Number(b.completed))

  if (!shown.length) return null

  const handleToggle = (task: NoteListTask) =>
    toggle(task).catch((error: unknown) =>
      showToast(errorMessage(error, 'Notes could not update this task.'), 'error'),
    )
  const handleTransfer = (task: NoteListTask) =>
    transfer(task).then(
      () => showToast(`“${task.title}” transferred to ${place}`),
      (error: unknown) =>
        showToast(errorMessage(error, 'This task could not be transferred.'), 'error'),
    )

  return (
    <Docket>
      <DocketHeader label="From Notes" count={shown.length} />
      {shown.map((task) => (
        <NoteTaskRow
          key={`${task.noteId}:${task.entryId}`}
          task={task}
          place={place}
          onToggle={handleToggle}
          onTransfer={handleTransfer}
        />
      ))}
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
  onToggle: (task: NoteListTask) => unknown
  onTransfer: (task: NoteListTask) => unknown
}) {
  const theme = useTheme()
  return (
    <TaskCard
      check={
        <Checkbox
          checked={task.completed}
          color={
            task.priority !== 'none'
              ? priorityColor(theme, task.priority)
              : undefined
          }
          label={`Mark ${task.title} ${task.completed ? 'not done' : 'done'} in Notes`}
          onChange={() => onToggle(task)}
        />
      }
      title={task.title}
      done={task.completed}
      due={gutterTime(task.dueDate, task.dueTime)}
      meta={
        <>
          <TaskChip icon={NotebookPen} label="Not transferred" maxWidth={130} />
          {task.priority !== 'none' && (
            <PriorityChip
              priority={task.priority}
              accent={
                task.completed
                  ? theme.mutedForeground
                  : priorityColor(theme, task.priority)
              }
            />
          )}
          <TaskChip
            label={task.noteTitle || 'Untitled'}
            accessibilityLabel={`From the note ${task.noteTitle || 'Untitled'}`}
            maxWidth={110}
          />
          {task.subtasks > 0 && (
            <TaskChip
              icon={ListChecks}
              label={String(task.subtasks)}
              accessibilityLabel={`${task.subtasks} subtasks`}
              maxWidth={60}
            />
          )}
        </>
      }
      trailing={
        task.completed ? undefined : (
          <IconButton
            icon={SendHorizontal}
            label={`Transfer ${task.title} to ${place}`}
            onPress={() => onTransfer(task)}
          />
        )
      }
    />
  )
}
