import { Link, useNavigate } from '@tanstack/react-router'
import {
  ExternalLink,
  FastForward,
  FolderInput,
  FolderOpen,
  Inbox,
  ListChecks,
  NotebookPen,
  Pencil,
  Repeat,
  SkipForward,
  Trash2,
} from 'lucide-react'
import { describeRecurrence } from '@todo/backend/convex/todos/recurrence'
import { forwardRef, useState } from 'react'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import { DeleteDialog } from '../delete-dialog'
import { SubtaskMeter } from './subtask-meter'
import { TodoCheckInput } from './todo-check-input'
import { UpdateTodoForm } from './update-todo-form'
import { PRIORITY_SPINE } from './entry-fields'
import { EntrySlip } from './entry-slip'
import { MoveTodoDialog, useMoveTodo } from './move-todo-dialog'
import type { Todo, TodoLocation } from '@/types/global'
import { useLocalMutation } from '@/state/hooks'
import { cn, truncateText } from '@/lib/utils'
import { GUTTER } from '@/components/app/docket'
import { gutterInk, gutterTime } from '@/lib/todo-time'
import { useIsMobile } from '@/hooks/use-mobile'
import { useFromNotes } from '@/hooks/use-note-list-tasks'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'

interface TodoCardProps {
  todo: Todo & { location?: TodoLocation }
  /**
   * `entry` — a ruled line printed on a docket sheet. The default, and what
   * every list in the app uses.
   * `card` — a discrete object you can pick up. Only the kanban board, where
   *   things are dragged between lanes, earns this.
   */
  variant?: 'entry' | 'card'
}

const chipClasses =
  'flex items-center gap-1.5 min-w-0 max-w-full rounded-sm border border-hairline bg-surface-sunken px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground'

function TodoLocationChip({ location }: { location: TodoLocation }) {
  if (!location.listId || !location.workspaceId) {
    return (
      <span className={chipClasses}>
        <Inbox className="size-3 shrink-0" />
        <span className="truncate">Inbox</span>
      </span>
    )
  }

  return (
    <Link
      to="/dashboard/workspace/$workspaceId/lists/$listId/todos"
      params={{ workspaceId: location.workspaceId, listId: location.listId }}
      search={{}}
      onClick={(e) => e.stopPropagation()}
      title={`${location.workspaceTitle} / ${location.listTitle}`}
      className={cn(
        chipClasses,
        'transition-colors hover:bg-muted hover:text-foreground',
      )}
    >
      <FolderOpen className="size-3 shrink-0" />
      <span className="truncate">{location.workspaceTitle}</span>
      <span className="text-muted-foreground/40">/</span>
      <span className="truncate text-foreground/70">{location.listTitle}</span>
    </Link>
  )
}

export const TodoCard = forwardRef<HTMLDivElement, TodoCardProps>(
  ({ todo, variant = 'entry' }: TodoCardProps, ref) => {
    const navigate = useNavigate()
    const openTodo = () =>
      void navigate({ to: '/todos/$todoId', params: { todoId: todo._id } })
    const [updateTodoDialogOpen, setUpdateTodoDialogOpen] = useState(false)
    const [deleteTodoDialogOpen, setDeleteTodoDialogOpen] = useState(false)
    const [moveToListOpen, setMoveToListOpen] = useState(false)
    const isMobile = useIsMobile()
    const fromNotes = useFromNotes()(todo)
    const deleteTodo = useLocalMutation('deleteTodo')
    const skipTodo = useLocalMutation('skipTodoOccurrence')
    const catchUpTodo = useLocalMutation('catchUpTodo')
    const status = todo.status
    const handleMoveToList = useMoveTodo(todo)

    const title = isMobile ? truncateText(todo.title) : todo.title

    // The spine colour encodes priority. `none` falls back to a plain rule so
    // an unprioritised task still reads as part of the same system. Shared with
    // the create form, where you pick the stroke this row will print.
    const spineColor = PRIORITY_SPINE

    // The gutter. Distance, not a date — the absolute date rides along in the
    // row's title so nothing is actually lost.
    const due = gutterTime(todo.dueDate, todo.dueTime, status)
    const repeats = todo.recurrence
      ? `, ${describeRecurrence(todo.recurrence).toLowerCase()}`
      : ''
    const rowTitle =
      todo.priority === 'none'
        ? `${todo.title} — ${due.long}${repeats}`
        : `${todo.title} — ${todo.priority} priority, ${due.long}${repeats}`
    function updateTodoDialogHandler(value: boolean) {
      setUpdateTodoDialogOpen(value)
    }

    function deleteTodoDialogHandler(value: boolean) {
      setDeleteTodoDialogOpen(value)
    }

    function handleTodoDelete() {
      void deleteTodo({ todoId: todo._id })
      deleteTodoDialogHandler(false)
      toast.success('Todo deleted on this device')
    }

    const canSkip = !!todo.recurrence && status !== 'completed'
    function handleSkip() {
      void skipTodo({ todoId: todo._id })
      toast.success('Skipped for today')
    }
    const canCatchUp = !!todo.recurrence && status === 'overdue'
    function handleCatchUp() {
      void catchUpTodo({ todoId: todo._id })
      toast.success('Caught up to the next due date')
    }

    function handleContextMenuKeyDown(e: React.KeyboardEvent) {
      const key = e.key.toLowerCase()

      const actions: Record<string, (() => void) | undefined> = {
        o: openTodo,
        e: () => setUpdateTodoDialogOpen(true),
        s: canSkip ? handleSkip : undefined,
        c: canCatchUp ? handleCatchUp : undefined,
        i: todo.listId ? () => handleMoveToList(undefined) : undefined,
        m: () => setMoveToListOpen(true),
        delete: () => setDeleteTodoDialogOpen(true),
      }

      const action = actions[key]
      if (action) {
        e.preventDefault()
        e.stopPropagation()
        action()
      }
    }

    return (
      <>
        <EntrySlip
          open={updateTodoDialogOpen}
          onOpenChange={updateTodoDialogHandler}
          label="Edit entry"
          destination={
            todo.recurrence ? describeRecurrence(todo.recurrence) : undefined
          }
          description="Change this todo's title, due date, repetition or priority."
        >
          <UpdateTodoForm
            todo={todo}
            setUpdateDialogIsOpen={updateTodoDialogHandler}
          />
        </EntrySlip>
        <DeleteDialog
          showTrigger={false}
          handleDelete={handleTodoDelete}
          setIsOpen={deleteTodoDialogHandler}
          isOpen={deleteTodoDialogOpen}
          dialogTitle="Are you sure you want to delete the Todo"
        />
        <MoveTodoDialog
          todo={todo}
          open={moveToListOpen}
          onOpenChange={setMoveToListOpen}
        />
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <motion.div
              ref={ref}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={openTodo}
              title={rowTitle}
              style={
                {
                  '--spine': spineColor[todo.priority],
                } as React.CSSProperties
              }
              className={cn(
                'spine group relative flex cursor-pointer items-start gap-3 py-3 pr-3 pl-4',
                variant === 'entry'
                  ? // A line printed on the sheet. It does not lift; the
                    // paper under it warms and the margin rule thickens.
                    'bg-card transition-colors duration-[var(--dur-2)] ease-[var(--ease-standard)] hover:bg-accent/45'
                  : // A discrete object, for lanes you drag between.
                    'rounded-md border border-hairline bg-card shadow-[inset_0_1px_0_0_var(--edge-highlight),var(--elev-1)] transition-[box-shadow,border-color] duration-[var(--dur-2)] ease-[var(--ease-out)] hover:border-hairline-strong hover:shadow-[inset_0_1px_0_0_var(--edge-highlight),var(--elev-3)]',
                status === 'completed' && 'spine-drained',
              )}
            >
              <div onClick={(e) => e.stopPropagation()} className="mt-px">
                <TodoCheckInput todo={todo} />
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h3
                  className={cn(
                    'text-sm leading-snug font-medium',
                    status === 'completed' &&
                      'text-muted-foreground line-through decoration-muted-foreground/50',
                  )}
                >
                  {title}
                  {/* A series mark, not a badge: the row says it comes back. */}
                  {todo.recurrence && (
                    <Repeat
                      aria-hidden
                      className="ml-1.5 inline size-3 shrink-0 align-[-1px] text-muted-foreground/60"
                    />
                  )}
                </h3>
                {/* What is left of this entry, without opening it. */}
                {todo.subTasks.total > 0 && (
                  <SubtaskMeter
                    className="mt-0.5"
                    total={todo.subTasks.total}
                    done={todo.subTasks.done}
                  />
                )}
                {(todo.location || fromNotes) && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    {todo.location && (
                      <TodoLocationChip location={todo.location} />
                    )}
                    {fromNotes && (
                      <span className={chipClasses}>
                        <NotebookPen className="size-3 shrink-0" />
                        <span className="truncate">
                          From Notes · Transferred
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* The gutter. Same column on every row of every sheet, so a
                    stack of entries reads as one stripe of urgency. */}
              <span
                data-numeric
                className={cn(
                  'mt-0.5 font-mono text-[11px] leading-5 font-semibold',
                  GUTTER,
                  status === 'completed'
                    ? 'text-muted-foreground/40'
                    : gutterInk[due.tone],
                )}
              >
                {due.short}
              </span>
            </motion.div>
          </ContextMenuTrigger>
          <ContextMenuContent
            onKeyDown={handleContextMenuKeyDown}
            style={
              {
                '--spine':
                  todo.priority === 'none'
                    ? 'var(--primary)'
                    : spineColor[todo.priority],
              } as React.CSSProperties
            }
            className="spine w-64 p-0 pl-[3px]"
          >
            {/* ── Header ── */}
            <div className="px-3 pt-3 pb-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-tight truncate flex-1">
                  {todo.title}
                </p>
                <span
                  className={cn(
                    'shrink-0 font-mono text-[9px] font-bold uppercase tracking-[0.15em] rounded-full px-1.5 py-0.5',
                    status === 'completed' && 'bg-chart-3/15 text-chart-3',
                    status === 'pending' && 'bg-chart-4/15 text-chart-4',
                    status === 'overdue' &&
                      'bg-destructive/15 text-destructive',
                  )}
                >
                  {status}
                </span>
              </div>
              {todo.priority !== 'none' && (
                <div className="flex items-center gap-1.5 mt-1.5">
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      todo.priority === 'high' && 'bg-destructive',
                      todo.priority === 'medium' && 'bg-chart-4',
                      todo.priority === 'low' && 'bg-chart-2',
                    )}
                  />
                  <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                    {todo.priority} priority
                  </span>
                </div>
              )}
              {todo.recurrence && (
                <div className="flex items-center gap-1.5 mt-1.5">
                  <Repeat className="size-3 text-muted-foreground" />
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {describeRecurrence(todo.recurrence)}
                  </span>
                </div>
              )}
              {todo.subTasks.total > 0 && (
                <div className="flex items-center gap-1.5 mt-1.5">
                  <ListChecks className="size-3 text-muted-foreground" />
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {todo.subTasks.done} of {todo.subTasks.total} subtasks done
                  </span>
                </div>
              )}
            </div>

            <ContextMenuSeparator />

            {/* ── Actions ── */}
            <div className="p-1.5">
              <ContextMenuLabel>Actions</ContextMenuLabel>
              <ContextMenuGroup>
                <ContextMenuItem onSelect={openTodo}>
                  <ExternalLink className="size-4" />
                  Open details
                  <ContextMenuShortcut>O</ContextMenuShortcut>
                </ContextMenuItem>
                <ContextMenuItem onSelect={() => setUpdateTodoDialogOpen(true)}>
                  <Pencil className="size-4" />
                  Edit todo
                  <ContextMenuShortcut>E</ContextMenuShortcut>
                </ContextMenuItem>
                {canSkip && (
                  <ContextMenuItem onSelect={handleSkip}>
                    <SkipForward className="size-4" />
                    Skip today
                    <ContextMenuShortcut>S</ContextMenuShortcut>
                  </ContextMenuItem>
                )}
                {canCatchUp && (
                  <ContextMenuItem onSelect={handleCatchUp}>
                    <FastForward className="size-4" />
                    Catch up
                    <ContextMenuShortcut>C</ContextMenuShortcut>
                  </ContextMenuItem>
                )}
              </ContextMenuGroup>
            </div>

            <ContextMenuSeparator />

            {/* ── Organize ── */}
            <div className="p-1.5">
              <ContextMenuLabel>Organize</ContextMenuLabel>
              <ContextMenuGroup>
                {todo.listId ? (
                  <ContextMenuItem onSelect={() => handleMoveToList(undefined)}>
                    <Inbox className="size-4" />
                    Move to inbox
                    <ContextMenuShortcut>I</ContextMenuShortcut>
                  </ContextMenuItem>
                ) : null}
                <ContextMenuItem onSelect={() => setMoveToListOpen(true)}>
                  <FolderInput className="size-4" />
                  Move to list
                  <ContextMenuShortcut>M</ContextMenuShortcut>
                </ContextMenuItem>
              </ContextMenuGroup>
            </div>

            <ContextMenuSeparator />

            {/* ── Danger Zone ── */}
            <div className="p-1.5 bg-destructive/[0.03] dark:bg-destructive/[0.06] rounded-b-lg">
              <ContextMenuItem
                variant="destructive"
                onSelect={() => setDeleteTodoDialogOpen(true)}
              >
                <Trash2 className="size-4" />
                Delete todo
                <ContextMenuShortcut>Del</ContextMenuShortcut>
              </ContextMenuItem>
            </div>
          </ContextMenuContent>
        </ContextMenu>
      </>
    )
  },
)
