import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  BarChart3,
  ChevronsUpDown,
  Pause,
  Play,
  Settings2,
  SkipForward,
  Square,
  X,
} from 'lucide-react'
import { useMutation } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { PHASE_LABEL, clock } from '@todo/backend/convex/pomodoro/timer'
import { FocusDial, PomoBeads } from './focus-dial'
import { FocusSettings } from './focus-settings'
import { useStartFocus } from './start-focus'
import { useFocus } from './use-focus'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { useLocalQuery } from '@/state/hooks'

/** The timer: a task, a dial, and how the day's first 3 hours are going. */
export function FocusPage() {
  const focus = useFocus()
  const { timer, settings, deep, remainingMs, today } = focus
  const startFocus = useStartFocus()
  const assign = useMutation(api.pomodoro.mutations.assign)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [chosen, setChosen] = useState<{ id: string; title: string }>()

  if (!timer || !settings)
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-6 p-6">
        <Skeleton className="size-72 rounded-full" />
      </div>
    )

  const idle = timer.status === 'idle'
  const running = timer.status === 'running'
  const task = idle ? chosen : timer.task
  const tracking = !!timer.planDate && timer.planDate === deep?.date
  const pick = (next?: { id: string; title: string }) => {
    if (idle) setChosen(next)
    // A running block goes wholly to the task it ends on.
    else void assign({ task: next, planDate: undefined })
  }
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-8 p-2 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-muted-foreground">Focus</h2>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="gap-1.5" asChild>
            <Link to="/focus/stats">
              <BarChart3 className="size-4" /> Statistics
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
        </div>
      </header>

      <FocusDial
        phase={timer.phase}
        durationMs={timer.durationMs}
        remainingMs={remainingMs}
        running={running}
      >
        <span className="text-xs font-semibold tracking-[0.2em] text-muted-foreground uppercase">
          {PHASE_LABEL[timer.phase]}
        </span>
        <span
          data-numeric
          role="timer"
          className="my-1 text-6xl font-bold tracking-tight tabular-nums"
        >
          {clock(remainingMs)}
        </span>
        <span className="text-xs text-muted-foreground">
          {timer.status === 'paused'
            ? 'Paused'
            : timer.status === 'waiting'
              ? 'Ready when you are'
              : running
                ? `Pomodoro ${Math.min(timer.cycleCount + 1, settings.longBreakEvery)} of ${settings.longBreakEvery}`
                : 'Ready'}
        </span>
      </FocusDial>

      <PomoBeads
        done={timer.cycleCount}
        total={settings.longBreakEvery}
        active={running && timer.phase === 'focus'}
        label={`${timer.cycleCount} of ${settings.longBreakEvery} pomodoros before a long break`}
      />

      <div className="flex items-center justify-center gap-3">
        {idle ? (
          <Button size="lg" className="min-w-40 gap-2" onClick={() => startFocus(task)}>
            <Play className="size-4" /> Start focus
          </Button>
        ) : running ? (
          <Button size="lg" className="min-w-40 gap-2" onClick={() => void focus.pause()}>
            <Pause className="size-4" /> Pause
          </Button>
        ) : (
          <Button size="lg" className="min-w-40 gap-2" onClick={() => void focus.resume()}>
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

      <TaskPicker today={today} task={task} onPick={pick} />

      {deep && (
        <section
          className="rounded-xl border border-hairline bg-card p-4 shadow-elev-1"
          aria-label="First 3 hours"
        >
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-primary">
                First 3 hours{tracking ? ' · tracking' : ''}
              </p>
              <p className="truncate font-semibold">{deep.title}</p>
            </div>
            <p className="shrink-0 text-sm text-muted-foreground">
              {deep.left
                ? `${deep.left} ${deep.left === 1 ? 'pomo' : 'pomos'} left`
                : 'Done'}
            </p>
          </div>
          <PomoBeads
            done={deep.done}
            total={deep.target}
            active={tracking && running && timer.phase === 'focus'}
            label={`${deep.done} of ${deep.target} pomodoros for your first 3 hours`}
          />
          {idle && task?.id !== deep.taskId && (
            <Button
              variant="link"
              size="sm"
              className="mt-2 h-auto w-full p-0"
              onClick={() => setChosen({ id: deep.taskId, title: deep.title })}
            >
              Focus on this now
            </Button>
          )}
        </section>
      )}
      <FocusSettings
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={settings}
      />
    </div>
  )
}

/** What the time counts towards; open tasks only, soonest first. */
function TaskPicker({
  today,
  task,
  onPick,
}: {
  today: string
  task?: { id: string; title: string }
  onPick: (task?: { id: string; title: string }) => void
}) {
  const [open, setOpen] = useState(false)
  const overdue = useLocalQuery('GetAllOverdueTodos', {})
  const upcoming = useLocalQuery('GetAllUpcomingTodos', { today })
  const inbox = useLocalQuery('GetInboxPendingTodos', {})
  const todos = useMemo(() => {
    const seen = new Map(
      [...overdue, ...upcoming, ...inbox].map((todo) => [todo._id as string, todo]),
    )
    return [...seen.values()]
  }, [overdue, upcoming, inbox])
  return (
    <div className="flex items-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="min-w-0 flex-1 justify-between gap-2 font-normal"
          >
            <span className="truncate">{task?.title ?? 'Choose a task (optional)'}</span>
            <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
          <Command>
            <CommandInput placeholder="Search your tasks…" />
            <CommandList>
              <CommandEmpty>No open task matches.</CommandEmpty>
              <CommandGroup>
                {todos.map((todo) => (
                  <CommandItem
                    key={todo._id}
                    value={`${todo.title} ${todo._id}`}
                    onSelect={() => {
                      onPick({ id: todo._id, title: todo.title })
                      setOpen(false)
                    }}
                  >
                    <span className="truncate">{todo.title}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {task && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Clear the task"
          onClick={() => onPick(undefined)}
        >
          <X className="size-4" />
        </Button>
      )}
    </div>
  )
}
