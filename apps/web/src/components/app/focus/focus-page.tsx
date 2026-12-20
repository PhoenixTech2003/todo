import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  BarChart3,
  Check,
  ChevronRight,
  ChevronUp,
  Crosshair,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Quote,
  Settings2,
  SkipForward,
  Square,
} from 'lucide-react'
import { useMutation } from 'convex/react'
import { toast } from 'sonner'
import { api } from '@todo/backend/convex/_generated/api'
import { PHASE_LABEL, clock } from '@todo/backend/convex/pomodoro/timer'
import { useBreakQuote } from '@todo/backend/quotes'
import { FocusDial, PomoBeads } from './focus-dial'
import { FocusTimeline, TodayCards } from './focus-record'
import { FocusSettings } from './focus-settings'
import { BreakQuote } from './quotes-page'
import { useChooseTask } from './start-focus'
import { SubTaskFacts, TaskFacts } from './task-facts'
import { useFocus, useFocusTasks } from './use-focus'
import type { TimerTask } from '@todo/backend/convex/pomodoro/timer'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { PRIORITY_SPINE } from '@/components/app/todos/entry-fields'
import { EntrySlip } from '@/components/app/todos/entry-slip'
import { CreateTodoForm } from '@/components/app/todos/create-todo-form'
import { useLocalMutation } from '@/state/hooks'
import { useIsMobile } from '@/hooks/use-mobile'
import { useDocked } from '@/components/app/island/docked'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

const SIDEBAR_KEY = 'focus-sidebar-minimized'

type Chosen = TimerTask & { planDate?: string }

/** The clock, fixed in place, with what you're focusing on beneath it. */
export function FocusPage() {
  const focus = useFocus()
  const { timer, settings, deep, remainingMs } = focus
  const quote = useBreakQuote(timer, settings)
  const chooseTask = useChooseTask()
  const assign = useMutation(api.pomodoro.mutations.assign)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [picked, setPicked] = useState<Chosen>()
  const focusTasks = useFocusTasks()
  // A task finished since it was picked is no longer the next one up.
  const chosen = focusTasks.find(picked?.id).todo ? picked : undefined
  const toggleTodo = useLocalMutation('toggleTodoStatus')
  const toggleSubTask = useLocalMutation('toggleSubTask')
  const isMobile = useIsMobile()
  const [minimized, setMinimized] = useState(
    () => localStorage.getItem(SIDEBAR_KEY) === 'true',
  )
  const [sheetOpen, setSheetOpen] = useState(false)
  const docked = useDocked()
  const [recordOpen, setRecordOpen] = useState(false)
  const toggleSidebar = () => {
    if (isMobile) return setSheetOpen(true)
    localStorage.setItem(SIDEBAR_KEY, String(!minimized))
    setMinimized(!minimized)
  }

  if (!timer || !settings)
    return (
      <div className="flex flex-1 items-center justify-center">
        <Skeleton className="size-72 rounded-full" />
      </div>
    )

  const idle = timer.status === 'idle'
  const running = timer.status === 'running'
  const task = idle ? chosen : timer.task
  const isDeep = !!task && task.id === deep?.taskId
  const { todo: taskTodo, subtask: taskSub } = focusTasks.find(task?.id)
  const apply = (next?: TimerTask, planDate?: string) => {
    if (idle) setPicked(next && { ...next, planDate })
    // A running block goes wholly to the task it ends on.
    else void assign({ task: next, planDate })
  }
  const markDone = (id: string) =>
    (taskSub
      ? toggleSubTask({ subTaskId: id, completed: true })
      : toggleTodo({ todoId: id, status: 'completed' })
    )
      .then(() => focus.endTask(id))
      .catch((error: Error) => toast.error(error.message))
  return (
    <div
      className={`flex min-h-0 flex-1 gap-6 ${docked ? 'relative overflow-hidden' : ''}`}
    >
      <div
        className={`mx-auto flex min-h-0 w-full max-w-xl min-w-0 flex-1 flex-col ${docked ? 'pb-12' : ''}`}
      >
        <header className="flex shrink-0 items-center justify-end gap-1">
          <Button variant="ghost" size="sm" className="gap-1.5" asChild>
            <Link to="/focus/stats">
              <BarChart3 className="size-4" /> Statistics
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Break quotes"
            title="Break quotes"
            asChild
          >
            <Link to="/focus/quotes">
              <Quote className="size-4" />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Pomodoro settings"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 className="size-4" />
          </Button>
          {!docked && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={
                !isMobile && !minimized
                  ? 'Minimize the sidebar'
                  : 'Show the sidebar'
              }
              title={
                !isMobile && !minimized
                  ? 'Minimize the sidebar'
                  : 'Show the sidebar'
              }
              onClick={toggleSidebar}
            >
              {!isMobile && !minimized ? (
                <PanelRightClose className="size-4" />
              ) : (
                <PanelRightOpen className="size-4" />
              )}
            </Button>
          )}
        </header>

        <div className="flex min-h-0 flex-1 flex-col justify-center gap-6">
          <div className="mx-auto w-full max-w-[min(340px,48vh)]">
            <FocusDial
              phase={timer.phase}
              durationMs={timer.durationMs}
              remainingMs={remainingMs}
              running={running}
            >
              <span className="text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">
                {timer.status === 'paused'
                  ? 'Paused'
                  : PHASE_LABEL[timer.phase]}
              </span>
              <span
                data-numeric
                role="timer"
                className="my-1 text-6xl font-bold tracking-tight tabular-nums"
              >
                {clock(remainingMs)}
              </span>
            </FocusDial>
          </div>

          <div className="flex items-center justify-center gap-3">
            {idle ? (
              <Button
                size="lg"
                className="min-w-40 gap-2"
                onClick={() =>
                  void focus.start(
                    chosen
                      ? {
                          task: { id: chosen.id, title: chosen.title },
                          planDate: chosen.planDate,
                        }
                      : {},
                  )
                }
              >
                <Play className="size-4" /> Start focus
              </Button>
            ) : running ? (
              <Button
                size="lg"
                className="min-w-40 gap-2"
                onClick={() => void focus.pause()}
              >
                <Pause className="size-4" /> Pause
              </Button>
            ) : (
              <Button
                size="lg"
                className="min-w-40 gap-2"
                onClick={() => void focus.resume()}
              >
                <Play className="size-4" />
                {timer.status === 'paused'
                  ? 'Resume'
                  : `Start ${PHASE_LABEL[timer.phase].toLowerCase()}`}
              </Button>
            )}
            {!idle && (
              <>
                <Button
                  size="icon-lg"
                  variant="outline"
                  aria-label="Skip this phase"
                  title="Skip this phase"
                  onClick={() => void focus.skip()}
                >
                  <SkipForward className="size-4" />
                </Button>
                <Button
                  size="icon-lg"
                  variant="outline"
                  aria-label="Stop the timer"
                  title="Stop the timer"
                  onClick={() => void focus.stop()}
                >
                  <Square className="size-4" />
                </Button>
              </>
            )}
          </div>

          {quote && <BreakQuote quote={quote} />}

          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              aria-label={
                task
                  ? `Focusing on ${task.title}. Change the task`
                  : 'Choose a task'
              }
              className="flex min-w-0 flex-1 flex-col gap-3 rounded-xl border border-hairline bg-card px-4 py-3 text-left shadow-elev-1 transition-colors hover:bg-muted/60"
            >
              <span className="flex items-center gap-3">
                <Crosshair
                  className={`size-4 shrink-0 ${task ? 'text-primary' : 'text-muted-foreground'}`}
                />
                <span
                  className={`min-w-0 flex-1 truncate text-sm font-semibold ${task ? '' : 'text-muted-foreground'}`}
                >
                  {taskSub?.title ??
                    taskTodo?.title ??
                    task?.title ??
                    'Choose a task'}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </span>
              {taskSub ? (
                <SubTaskFacts subtask={taskSub} />
              ) : (
                taskTodo && <TaskFacts todo={taskTodo} showLocation />
              )}
              {isDeep && (
                <span className="flex flex-col items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    First 3 hours ·{' '}
                    {deep.left
                      ? `${deep.left} ${deep.left === 1 ? 'pomo' : 'pomos'} left`
                      : 'done'}
                  </span>
                  <PomoBeads
                    done={deep.done}
                    total={deep.target}
                    active={running && timer.phase === 'focus'}
                    label={`${deep.done} of ${deep.target} pomodoros for your first 3 hours`}
                  />
                </span>
              )}
            </button>
            {task && (
              <Button
                size="icon-lg"
                variant="outline"
                aria-label={`Mark ${task.title} done`}
                title="Mark this task done"
                onClick={() => void markDone(task.id)}
              >
                <Check className="size-4" />
              </Button>
            )}
          </div>
        </div>

        <TaskPicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          current={task?.id}
          onClear={task ? () => apply(undefined) : undefined}
          onPick={(next) =>
            chooseTask(next, (planDate) => apply(next, planDate))
          }
        />
        <FocusSettings
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          settings={settings}
        />
      </div>
      {docked && (
        // The timer keeps the panel; the record waits in a tab beneath it.
        <section
          aria-label="Focus record"
          className={`absolute inset-x-0 bottom-0 z-10 flex h-[70%] flex-col rounded-t-2xl border border-b-0 border-hairline bg-card shadow-elev-2 transition-transform duration-300 ${recordOpen ? '' : 'translate-y-[calc(100%-3rem)]'}`}
        >
          <button
            type="button"
            aria-expanded={recordOpen}
            onClick={() => setRecordOpen(!recordOpen)}
            className="flex h-12 shrink-0 items-center justify-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
          >
            Focus record
            <ChevronUp
              className={`size-4 transition-transform ${recordOpen ? 'rotate-180' : ''}`}
            />
          </button>
          <div
            inert={!recordOpen}
            className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4"
          >
            <TodayCards today={focus.today} />
            <FocusTimeline today={focus.today} />
          </div>
        </section>
      )}
      {!docked && !isMobile && !minimized && (
        <aside
          aria-label="Focus record"
          className="flex min-h-0 w-80 shrink-0 flex-col gap-5 border-l border-hairline pl-6"
        >
          <TodayCards today={focus.today} />
          <h3 className="font-semibold">Focus record</h3>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FocusTimeline today={focus.today} />
          </div>
        </aside>
      )}
      {!docked && isMobile && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent className="overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Focus record</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col gap-5 px-4 pb-6">
              <TodayCards today={focus.today} />
              <FocusTimeline today={focus.today} />
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}

/** Every open task by list; the search and the add button stay in place. */
function TaskPicker({
  open,
  onOpenChange,
  current,
  onClear,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  current?: string
  onClear?: () => void
  onPick: (task: TimerTask) => void
}) {
  const { todos, subtasks } = useFocusTasks()
  const [creating, setCreating] = useState(false)
  const partsOf = new Map<string, typeof subtasks>()
  for (const part of subtasks)
    partsOf.set(part.todoId, [...(partsOf.get(part.todoId) ?? []), part])
  const groups = new Map<string, typeof todos>()
  for (const todo of todos) {
    const { listTitle, workspaceTitle } = todo.location
    const name = listTitle ? `${workspaceTitle} › ${listTitle}` : 'Inbox'
    groups.set(name, [...(groups.get(name) ?? []), todo])
  }
  const sections = [...groups].sort(
    ([a], [b]) =>
      Number(b === 'Inbox') - Number(a === 'Inbox') || a.localeCompare(b),
  )
  return (
    <>
      <CommandDialog open={open} onOpenChange={onOpenChange}>
        <div className="flex items-center gap-2 pr-10">
          <div className="min-w-0 flex-1">
            <CommandInput placeholder="Search your tasks…" />
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Add a task"
            title="Add a task"
            onClick={() => setCreating(true)}
          >
            <Plus className="size-4" />
          </Button>
        </div>
        <CommandList>
          <CommandEmpty>No open task matches.</CommandEmpty>
          {onClear && (
            <CommandGroup>
              <CommandItem
                value="No task"
                onSelect={() => {
                  onClear()
                  onOpenChange(false)
                }}
              >
                <span className="text-muted-foreground">No task</span>
              </CommandItem>
            </CommandGroup>
          )}
          {sections.map(([name, rows]) => (
            <CommandGroup key={name} heading={name}>
              {rows.flatMap((todo) => [
                <CommandItem
                  key={todo._id}
                  value={`${todo.title} ${todo._id}`}
                  onSelect={() => {
                    onOpenChange(false)
                    onPick({ id: todo._id, title: todo.title })
                  }}
                >
                  <span
                    className="spine flex min-w-0 flex-1 flex-col gap-1 pl-3"
                    style={
                      {
                        '--spine': PRIORITY_SPINE[todo.priority],
                      } as React.CSSProperties
                    }
                  >
                    <span className="truncate font-medium">{todo.title}</span>
                    <TaskFacts todo={todo} />
                  </span>
                  {current === todo._id && (
                    <Check className="size-4 text-primary" />
                  )}
                </CommandItem>,
                ...(partsOf.get(todo._id) ?? []).map((part) => (
                  <CommandItem
                    key={part._id}
                    // The todo's title too, so searching for it finds its parts.
                    value={`${part.title} ${todo.title} ${part._id}`}
                    onSelect={() => {
                      onOpenChange(false)
                      onPick({ id: part._id, title: part.title })
                    }}
                    className="ml-5 border-l border-hairline"
                  >
                    <span
                      className="spine flex min-w-0 flex-1 flex-col gap-0.5 pl-3"
                      style={
                        {
                          '--spine': PRIORITY_SPINE[part.priority ?? 'none'],
                        } as React.CSSProperties
                      }
                    >
                      <span className="truncate text-sm">{part.title}</span>
                      <span className="text-[11px] text-muted-foreground">
                        Subtask
                      </span>
                    </span>
                    {current === part._id && (
                      <Check className="size-4 text-primary" />
                    )}
                  </CommandItem>
                )),
              ])}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
      {creating && (
        <EntrySlip
          open
          onOpenChange={setCreating}
          label="New entry"
          destination="Focus"
          description="Write a todo, then choose it to focus on."
        >
          <CreateTodoForm chooseList setCreateDialogIsOpen={setCreating} />
        </EntrySlip>
      )}
    </>
  )
}
