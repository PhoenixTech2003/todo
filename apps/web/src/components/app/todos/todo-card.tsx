import { Link, useNavigate } from '@tanstack/react-router'
import {
  BellOff,
  BellRing,
  ChevronRight,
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
import { describeSilence, isSilenced } from '@todo/backend/convex/todos/silence'
import { forwardRef, useState } from 'react'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import { isFromNotes } from '@todo/backend/convex/notes/ids'
import { DeleteDialog } from '../delete-dialog'
import { TodoCheckInput } from './todo-check-input'
import { UpdateTodoForm } from './update-todo-form'
import { PRIORITY_SPINE } from './entry-fields'
import { EntrySlip } from './entry-slip'
import { DuePill, Meta, MetaLine, PriorityMeta } from './task-row'
import { MoveTodoDialog, useMoveTodo } from './move-todo-dialog'
import { SilenceDialog, useResumeTodo } from './silence-dialog'
import type { Todo, TodoLocation } from '@/types/global'
import { useLocalMutation } from '@/state/hooks'
import { cn, truncateText } from '@/lib/utils'
import { gutterTime } from '@/lib/todo-time'
import { useIsMobile } from '@/hooks/use-mobile'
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
  showDate?: boolean
  /** Off on a list's own page, where every task shares the same home. */
  showLocation?: boolean
}

function TodoLocationMeta({ location }: { location: TodoLocation }) {
  if (!location.listId || !location.workspaceId)
    return <Meta icon={Inbox}>Inbox</Meta>
  return (
    <Link
      to="/dashboard/workspace/$workspaceId/lists/$listId/todos"
      params={{ workspaceId: location.workspaceId, listId: location.listId }}
      search={{}}
      onClick={(e) => e.stopPropagation()}
      title={`${location.workspaceTitle} / ${location.listTitle}`}
      className="min-w-0 transition-colors hover:text-foreground"
    >
      <Meta icon={FolderOpen}>
        {location.workspaceTitle}
        <ChevronRight className="mx-0.5 inline size-3 align-[-2px] opacity-50" />
        {location.listTitle}
      </Meta>
    </Link>
  )
}

export const TodoCard = forwardRef<HTMLDivElement, TodoCardProps>(
  (
    {
      todo,
      variant = 'entry',
      showDate = true,
      showLocation = true,
    }: TodoCardProps,
    ref,
  ) => {
    const navigate = useNavigate()
    const openTodo = () =>
      void navigate({ to: '/todos/$todoId', params: { todoId: todo._id } })
    const [updateTodoDialogOpen, setUpdateTodoDialogOpen] = useState(false)
    const [deleteTodoDialogOpen, setDeleteTodoDialogOpen] = useState(false)
    const [moveToListOpen, setMoveToListOpen] = useState(false)
    const [silenceOpen, setSilenceOpen] = useState(false)
    const handleResume = useResumeTodo(todo)
    const silenced = isSilenced(todo)
    const isMobile = useIsMobile()
    const fromNotes = isFromNotes(todo)
    const deleteTodo = useLocalMutation('deleteTodo')
    const skipTodo = useLocalMutation('skipTodoOccurrence')
    const catchUpTodo = useLocalMutation('catchUpTodo')
    const status = todo.status
    const handleMoveToList = useMoveTodo(todo)

    const title = isMobile ? truncateText(todo.title) : todo.title

    // The gutter: the day it is due, or only the time when that is today. The
    // full date rides along in the row's title so nothing is actually lost.
    const due = gutterTime(todo.dueDate, todo.dueTime, status)
    // Narrow board cards carry the due date under the title, not beside it.
    const showDue = showDate || !!todo.dueTime
    const hasMeta =
      todo.priority !== 'none' ||
      (showLocation && !!todo.location) ||
      !!todo.recurrence ||
      todo.subTasks.total > 0 ||
      fromNotes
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

    const canSilence = !!todo.recurrence && status !== 'completed'
    const canSkip = canSilence && !silenced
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
        z: canSilence ? () => setSilenceOpen(true) : undefined,
        r: silenced ? () => void handleResume() : undefined,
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
        {canSilence && (
          <SilenceDialog
            todo={todo}
            open={silenceOpen}
            onOpenChange={setSilenceOpen}
          />
        )}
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
              className={cn(
                'group relative flex cursor-pointer items-start gap-3 px-4 py-3',
                variant === 'entry'
                  ? 'bg-card transition-colors duration-[var(--dur-2)] hover:bg-muted/50'
                  : 'rounded-lg border border-hairline bg-card shadow-elev-1 transition-[box-shadow,border-color] duration-[var(--dur-2)] hover:border-hairline-strong hover:shadow-elev-2',
              )}
            >
              <div onClick={(e) => e.stopPropagation()} className="pt-0.5">
                <TodoCheckInput todo={todo} />
              </div>

              <div
                className={cn(
                  'flex min-w-0 flex-1 flex-col gap-1.5',
                  silenced && 'opacity-55',
                )}
              >
                <div className="flex items-start gap-3">
                  <h3
                    className={cn(
                      'min-w-0 flex-1 text-[14.5px] leading-snug font-medium text-foreground [overflow-wrap:anywhere]',
                      status === 'completed' &&
                        'text-muted-foreground line-through decoration-muted-foreground/50',
                    )}
                  >
                    {title}
                  </h3>
                  {variant === 'entry' && showDue && (
                    <DuePill
                      dueDate={todo.dueDate}
                      dueTime={todo.dueTime}
                      status={status}
                      className="-my-0.5"
                    />
                  )}
                </div>
                {(hasMeta || (variant === 'card' && showDue)) && (
                  <MetaLine>
                    {variant === 'card' && showDue && (
                      <DuePill
                        dueDate={todo.dueDate}
                        dueTime={todo.dueTime}
                        status={status}
                        className="-mx-0.5"
                      />
                    )}
                    {silenced && (
                      <Meta icon={BellOff}>
                        {describeSilence(todo.silence)}
                      </Meta>
                    )}
                    <PriorityMeta priority={todo.priority} />
                    {showLocation && todo.location && (
                      <TodoLocationMeta location={todo.location} />
                    )}
                    {todo.recurrence && (
                      <Meta icon={Repeat}>
                        {describeRecurrence(todo.recurrence)}
                      </Meta>
                    )}
                    {todo.subTasks.total > 0 && (
                      <Meta
                        icon={ListChecks}
                        className={
                          todo.subTasks.done === todo.subTasks.total
                            ? 'text-chart-3'
                            : undefined
                        }
                      >
                        {todo.subTasks.done}/{todo.subTasks.total}
                      </Meta>
                    )}
                    {fromNotes && <Meta icon={NotebookPen}>From Notes</Meta>}
                  </MetaLine>
                )}
              </div>
            </motion.div>
          </ContextMenuTrigger>
          <ContextMenuContent
            onKeyDown={handleContextMenuKeyDown}
            style={
              {
                '--spine':
                  todo.priority === 'none'
                    ? 'var(--primary)'
                    : PRIORITY_SPINE[todo.priority],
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
                {silenced && (
                  <ContextMenuItem onSelect={() => void handleResume()}>
                    <BellRing className="size-4" />
                    Resume now
                    <ContextMenuShortcut>R</ContextMenuShortcut>
                  </ContextMenuItem>
                )}
                {canSilence && (
                  <ContextMenuItem onSelect={() => setSilenceOpen(true)}>
                    <BellOff className="size-4" />
                    {silenced ? 'Change silence' : 'Silence'}
                    <ContextMenuShortcut>Z</ContextMenuShortcut>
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
