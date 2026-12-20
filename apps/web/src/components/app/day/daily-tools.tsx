import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Check, Leaf, Pause, Play, Timer } from 'lucide-react'
import { toast } from 'sonner'
import { PHASE_LABEL, clock } from '@todo/backend/convex/pomodoro/timer'
import { useFocus } from '../focus/use-focus'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { Button } from '@/components/ui/button'

export function FocusShortcut() {
  const { timer, start, pause, resume, remainingMs } = useFocus()
  const running = timer?.status === 'running'
  function toggle() {
    const action = running
      ? pause()
      : timer?.status === 'idle'
        ? start()
        : resume()
    void action.catch(() => toast.error('Could not update the focus timer'))
  }
  return (
    <section className="daily-tool">
      <Link to="/focus">
        <Timer />
        {timer ? PHASE_LABEL[timer.phase] : 'Focus'}
        <ArrowUpRight />
      </Link>
      {timer ? (
        <div className="flex items-center justify-between gap-2 mt-4">
          <strong className="tabular-nums tracking-tight text-3xl font-semibold">
            {clock(remainingMs)}
          </strong>
          <Button onClick={toggle}>
            {running ? <Pause /> : <Play />}
            {running ? 'Pause' : timer.status === 'idle' ? 'Start' : 'Resume'}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground mt-3">
          Connect to sync your timer.
        </p>
      )}
      {timer?.task && (
        <p className="truncate mt-3 text-sm">{timer.task.title}</p>
      )}
    </section>
  )
}

export function DailyHabits({ today }: { today: string }) {
  const habits = useLocalQuery('getHabitsWithStatus', { today })
  const toggle = useLocalMutation('toggleHabitCompletion')
  return (
    <section className="daily-tool">
      <Link to="/habits">
        <Leaf />
        Habits
        <ArrowUpRight />
      </Link>
      {habits.length === 0 && (
        <div className="mt-3">
          <p className="text-sm text-muted-foreground mb-2">
            Choose one small habit to repeat this week.
          </p>
          <Link
            to="/habits"
            className="text-sm font-semibold text-primary hover:underline"
          >
            Set up a habit
          </Link>
        </div>
      )}
      {habits.map((h) => (
        <div key={h._id} className="flex items-center gap-3 mt-4 text-sm">
          {h.goal !== 'break' && (
            <button
              type="button"
              className="task-dot"
              role="checkbox"
              aria-label={h.title}
              aria-checked={h.completedToday}
              onClick={() =>
                void toggle({
                  habitId: h._id,
                  date: today,
                  completed: !h.completedToday,
                })
              }
            >
              {h.completedToday && <Check size={14} strokeWidth={3} />}
            </button>
          )}
          <Link
            className="flex-1 hover:text-primary break-words min-w-0"
            to="/habits/$habitId"
            params={{ habitId: h._id }}
          >
            {h.title}
          </Link>
          <span className="text-muted-foreground text-xs">
            {h.goal === 'break'
              ? h.completedToday
                ? 'Slip logged'
                : `${h.currentStreak}d clear`
              : h.frequency === 'weekly'
                ? h.checkedInThisWeek
                  ? 'Met this week'
                  : 'Weekly'
                : h.currentStreak
                  ? `${h.currentStreak}d streak`
                  : 'Daily'}
          </span>
        </div>
      ))}
    </section>
  )
}
