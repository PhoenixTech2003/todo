import { useState } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import {
  BellOff,
  BellRing,
  FastForward,
  FolderInput,
  Inbox,
  Maximize2,
  Pencil,
  Repeat,
  SkipForward,
  Timer,
  Trash2,
} from 'lucide-react'
import { describeRecurrence } from '@todo/backend/convex/todos/recurrence'
import { describeSilence, isSilenced } from '@todo/backend/convex/todos/silence'
import { toast } from 'sonner'
import { DeleteDialog } from '../delete-dialog'
import { BackButton } from '../back-button'
import { useStartFocus } from '../focus/start-focus'
import { FocusTime } from '../focus/focus-time'
import { StateHandler } from '../state-handler'
import { CreateSubtaskDialog } from './add-subtask-dialog'
import { EntrySlip } from './entry-slip'
import { MoveTodoDialog } from './move-todo-dialog'
import { PRIORITY_SPINE } from './entry-fields'
import { SilenceDialog, useResumeTodo } from './silence-dialog'
import { SubtaskItem } from './subtask-item'
import { SubtaskMeter } from './subtask-meter'
import { SubtasksDialog } from './subtasks-dialog'
import { TodoCheckInput } from './todo-check-input'
import { TodoDescription } from './todo-description'
import { UpdateTodoForm } from './update-todo-form'
import type { ReactNode } from 'react'
import type { Id } from '@todo/backend/convex/_generated/dataModel'
import type { Todo, TodoLocation } from '@/types/global'
import { TodoReminderPicker } from '@/components/app/reminders/todo-reminder-picker'
import { Docket, DocketHeader } from '@/components/app/docket'
import { Button } from '@/components/ui/button'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { gutterInk, gutterTime } from '@/lib/todo-time'
import { cn } from '@/lib/utils'

/** One line of the particulars block: label in the structural voice, value in ink. */
function Particular({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex items-baseline gap-3 px-4 py-2.5">
      <dt className="label-meta w-20 shrink-0 text-muted-foreground/70">
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-sm">{children}</dd>
    </div>
  )
}

/**
 * A todo's own page: the entry enlarged to a sheet of its own, with its
 * particulars, its parts and the description written beneath it.
 */
export function TodoPage({ todoId }: { todoId: string }) {
  const todo = useLocalQuery('getTodo', { todoId })
  if (!todo)
    return (
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <BackButton />
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            This todo is gone
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            It may have been deleted, or it has not reached this device yet.
          </p>
        </div>
      </div>
    )
  return <LoadedTodo todo={todo} />
}

function LoadedTodo({ todo }: { todo: Todo & { location: TodoLocation } }) {
  const startFocus = useStartFocus()
  const router = useRouter()
  const [editOpen, setEditOpen] = useState(false)
  const [moveOpen, setMoveOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [silenceOpen, setSilenceOpen] = useState(false)
  const resume = useResumeTodo(todo)
  const silenced = isSilenced(todo)
  const deleteTodo = useLocalMutation('deleteTodo')
  const skipTodo = useLocalMutation('skipTodoOccurrence')
  const catchUpTodo = useLocalMutation('catchUpTodo')
  const status = todo.status
  const due = gutterTime(todo.dueDate, todo.dueTime, status)

  return (
    // On wide screens the page fits the window: the description fills what is
    // left and scrolls inside, and the subtasks scroll in their own panel.
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 lg:min-h-0 lg:flex-1">
      <EntrySlip
        open={editOpen}
        onOpenChange={setEditOpen}
        label="Edit entry"
        destination={
          todo.recurrence ? describeRecurrence(todo.recurrence) : undefined
        }
        description="Change this todo's title, due date, repetition or priority."
      >
        <UpdateTodoForm todo={todo} setUpdateDialogIsOpen={setEditOpen} />
      </EntrySlip>
      <MoveTodoDialog todo={todo} open={moveOpen} onOpenChange={setMoveOpen} />
      {todo.recurrence && (
        <SilenceDialog
          todo={todo}
          open={silenceOpen}
          onOpenChange={setSilenceOpen}
        />
      )}
      <DeleteDialog
        showTrigger={false}
        isOpen={deleteOpen}
        setIsOpen={setDeleteOpen}
        dialogTitle="Are you sure you want to delete the Todo"
        handleDelete={() => {
          void deleteTodo({ todoId: todo._id })
          setDeleteOpen(false)
          toast.success('Todo deleted on this device')
          router.history.back()
        }}
      />

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <BackButton />
          <Location location={todo.location} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {todo.status !== 'completed' && (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => startFocus({ id: todo._id, title: todo.title })}
            >
              <Timer className="size-3.5" />
              Focus
            </Button>
          )}
          {todo.recurrence && todo.status === 'overdue' && (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                void catchUpTodo({ todoId: todo._id })
                toast.success('Caught up to the next due date')
              }}
            >
              <FastForward className="size-3.5" />
              Catch up
            </Button>
          )}
          {silenced && (
            <Button
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => void resume()}
            >
              <BellRing className="size-3.5" />
              Resume
            </Button>
          )}
          {todo.recurrence && todo.status !== 'completed' && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => setSilenceOpen(true)}
            >
              <BellOff className="size-3.5" />
              {silenced ? 'Change silence' : 'Silence'}
            </Button>
          )}
          {todo.recurrence && todo.status !== 'completed' && !silenced && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                void skipTodo({ todoId: todo._id })
                toast.success('Skipped for today')
              }}
            >
              <SkipForward className="size-3.5" />
              Skip today
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() => setEditOpen(true)}
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() => setMoveOpen(true)}
          >
            <FolderInput className="size-3.5" />
            Move
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8 text-destructive hover:text-destructive"
            onClick={() => setDeleteOpen(true)}
            aria-label="Delete todo"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </header>

      <FocusTime todo={todo} />

      {/* The entry itself, printed large: margin, check, title, gutter. */}
      <div
        style={
          { '--spine': PRIORITY_SPINE[todo.priority] } as React.CSSProperties
        }
        className={cn(
          'spine flex items-start gap-3 p-5 rounded-2xl bg-card border border-hairline',
          status === 'completed' && 'spine-drained',
        )}
      >
        <div className="mt-1.5 shrink-0">
          <TodoCheckInput todo={todo} />
        </div>
        <h1
          className={cn(
            'min-w-0 flex-1 text-2xl leading-tight font-bold tracking-tight sm:text-3xl',
            status === 'completed' &&
              'text-muted-foreground line-through decoration-muted-foreground/50',
          )}
        >
          {todo.title}
          {todo.recurrence && (
            <Repeat
              aria-hidden
              className="ml-2 inline size-4 align-[0px] text-muted-foreground/60"
            />
          )}
        </h1>
        <span
          data-numeric
          className={cn(
            'mt-2 shrink-0 font-mono text-sm font-semibold',
            status === 'completed'
              ? 'text-muted-foreground/40'
              : gutterInk[due.tone],
          )}
        >
          {due.short}
        </span>
      </div>

      <div className="grid items-start gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[minmax(0,1fr)] lg:items-stretch">
        {/* It scrolls itself on wide screens; the editor's toolbar sticks to its top. */}
        <section
          aria-label="Description"
          className="edge-lit flex flex-col rounded-2xl border border-hairline bg-card px-4 pt-3 pb-4 shadow-elev-2 sm:px-6 lg:order-1 lg:min-h-0 lg:overflow-y-auto [&_.de-content]:flex [&_.de-content]:flex-1 [&_.de-content]:flex-col [&_.de-root]:flex-1 [&_.tiptap]:flex-1"
        >
          <TodoDescription todo={todo} />
        </section>

        <div className="flex flex-col gap-6 lg:order-2 lg:min-h-0">
          <Docket className="shrink-0">
            <DocketHeader label="Particulars" />
            <dl className="divide-y divide-hairline">
              <Particular label="Due">
                {todo.dueDate ? (
                  <time dateTime={todo.dueDate}>{due.long}</time>
                ) : (
                  <span className="text-muted-foreground">No due date</span>
                )}
              </Particular>
              <Particular label="Reminder">
                <TodoReminderPicker todo={todo} />
              </Particular>
              <Particular label="Repeats">
                {todo.recurrence ? (
                  describeRecurrence(todo.recurrence)
                ) : (
                  <span className="text-muted-foreground">Never</span>
                )}
              </Particular>
              {silenced && (
                <Particular label="Silence">
                  {describeSilence(todo.silence)}
                </Particular>
              )}
              <Particular label="Priority">
                {todo.priority === 'none' ? (
                  <span className="text-muted-foreground">Unset</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="h-3 w-[3px] rounded-full"
                      style={{ background: PRIORITY_SPINE[todo.priority] }}
                    />
                    <span className="capitalize">{todo.priority}</span>
                  </span>
                )}
              </Particular>
              <Particular label="Status">
                <span className="capitalize">{status}</span>
              </Particular>
            </dl>
          </Docket>
          <Subtasks todo={todo} />
        </div>
      </div>
    </div>
  )
}

function Location({ location }: { location: TodoLocation }) {
  const chip =
    'flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-muted-foreground'
  if (!location.listId || !location.workspaceId)
    return (
      <Link to="/inbox" className={cn(chip, 'hover:text-foreground')}>
        <Inbox className="size-3.5 shrink-0" />
        Inbox
      </Link>
    )
  return (
    <Link
      to="/dashboard/workspace/$workspaceId/lists/$listId/todos"
      params={{ workspaceId: location.workspaceId, listId: location.listId }}
      search={{}}
      className={cn(chip, 'hover:text-foreground')}
    >
      <span className="truncate">{location.workspaceTitle}</span>
      <span className="text-muted-foreground/40">/</span>
      <span className="truncate text-foreground/70">{location.listTitle}</span>
    </Link>
  )
}

function Subtasks({ todo }: { todo: Todo }) {
  const { subtasks, progress } = useLocalQuery('GetAllSubtasks', {
    todoId: todo._id,
  })
  const toggleSubtask = useLocalMutation('toggleSubTask')
  const deleteSubtask = useLocalMutation('deleteSubTask')
  const [maximised, setMaximised] = useState(false)

  const handleToggle = (id: Id<'subTasks'>, checked: boolean) => {
    const finishesTodo = checked && progress.remaining === 1
    void toggleSubtask({ subTaskId: id, completed: checked })
    if (finishesTodo)
      toast.success('Every subtask is done — this todo is complete.')
  }

  return (
    <Docket className="flex max-h-[70vh] min-h-0 flex-col lg:max-h-none">
      <DocketHeader
        label="Subtasks"
        count={progress.total > 0 ? progress.total : undefined}
      >
        <CreateSubtaskDialog todoId={todo._id} destination={todo.title} />
        <button
          type="button"
          onClick={() => setMaximised(true)}
          aria-label="Open subtasks in a larger view"
          title="Maximise"
          className="rounded-sm p-1 text-muted-foreground transition-colors duration-[var(--dur-2)] hover:bg-accent/60 hover:text-foreground"
        >
          <Maximize2 className="size-3.5" />
        </button>
      </DocketHeader>
      <SubtasksDialog
        open={maximised}
        onOpenChange={setMaximised}
        todoId={todo._id}
        todoTitle={todo.title}
        subtasks={subtasks}
        progress={progress}
        onToggle={handleToggle}
        onDelete={(id) => deleteSubtask({ subTaskId: id })}
      />
      {progress.total > 0 && (
        <SubtaskMeter
          variant="bar"
          total={progress.total}
          done={progress.done}
          className="px-4 py-2.5"
        />
      )}
      <StateHandler
        isFetching={false}
        isError={false}
        error={null}
        isEmpty={subtasks.length === 0}
        emptyState={
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No subtasks yet. Break this down if it helps.
          </p>
        }
      >
        <div className="min-h-0 flex-1 divide-y divide-hairline overflow-y-auto px-4">
          {subtasks.map((subtask) => (
            <SubtaskItem
              key={subtask._id}
              st={subtask}
              onToggle={() => handleToggle(subtask._id, !subtask.completed)}
              onDelete={() => deleteSubtask({ subTaskId: subtask._id })}
              showInfo
            />
          ))}
        </div>
      </StateHandler>
    </Docket>
  )
}
