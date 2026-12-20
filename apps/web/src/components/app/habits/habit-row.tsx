import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { Check, Flame, Minus, Plus, Target, X } from 'lucide-react'
import { isDecaying } from '@todo/backend/convex/habits/xp'
import { CATEGORY_META } from './habit-helpers'
import { SlipLogger } from './slip-logger'
import type { HabitWithStatus } from '@/types/global'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { cn } from '@/lib/utils'

type Habit = HabitWithStatus & { checkedInThisWeek: boolean }
type Week = { days: Array<Date>; today: string }

export function HabitGroup({
  habits,
  days,
  today,
}: Week & { habits: Array<Habit> }) {
  const breaking = habits[0].goal === 'break'
  const title = breaking ? 'Breaking' : 'Building'
  return (
    <section
      aria-label={title}
      data-breaking={breaking}
      className="habit-group"
    >
      <div className="habit-line habit-dates">
        <h2>
          {title}
          <span>{habits.length}</span>
        </h2>
        {days.map((day) => (
          <time key={day.getTime()} dateTime={format(day, 'yyyy-MM-dd')}>
            {format(day, 'yyyy-MM-dd') === today
              ? 'Today'
              : format(day, 'EEE d')}
          </time>
        ))}
      </div>
      <ul>
        {habits.map((habit) => (
          <HabitRow key={habit._id} habit={habit} days={days} today={today} />
        ))}
      </ul>
    </section>
  )
}

function HabitRow({ habit, days, today }: Week & { habit: Habit }) {
  const toggle = useLocalMutation('toggleHabitCompletion')
  const [logging, setLogging] = useState<string | null>(null)
  const marked = useLocalQuery('getHabitCompletions', {
    habitId: habit._id,
    startDate: format(days[0], 'yyyy-MM-dd'),
    endDate: today,
  })
  const meta = CATEGORY_META[habit.category]
  const breaking = habit.goal === 'break'
  const started = format(habit._creationTime, 'yyyy-MM-dd')
  const weekly = habit.frequency === 'weekly'
  const streak = habit.currentStreak
  return (
    <li className="habit-line">
      <Link
        to="/habits/$habitId"
        params={{ habitId: habit._id }}
        aria-label={`Open ${habit.title}`}
        className="habit-name"
      >
        <span
          title={meta.label}
          className={cn('habit-icon', meta.bg, meta.accent)}
        >
          <meta.icon size={20} />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold" title={habit.title}>
            {habit.title}
          </span>
          <span className="habit-note">
            {habit.focus && (
              <Target
                size={14}
                className="text-primary"
                aria-label="In focus"
              />
            )}
            {breaking
              ? `${streak} ${streak === 1 ? 'day' : 'days'} clean`
              : weekly
                ? habit.checkedInThisWeek
                  ? 'Met this week'
                  : 'Weekly'
                : 'Daily'}
            {isDecaying(habit) && habit.decayXp > 0 ? (
              <span className="text-destructive">−{habit.decayXp} XP</span>
            ) : (
              !breaking &&
              !weekly &&
              streak > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Flame size={13} className="text-orange-500" />
                  {streak} {streak === 1 ? 'day' : 'days'}
                </span>
              )
            )}
          </span>
        </span>
      </Link>
      {days.map((day) => {
        const key = format(day, 'yyyy-MM-dd')
        const current = key === today
        const done = marked.includes(key)
        const clean = breaking && !done && !current && key >= started
        const date = current ? 'today' : format(day, 'EEEE d MMMM')
        const extra = current && weekly && habit.checkedInThisWeek && !done
        const action = extra
          ? 'Add extra check-in for'
          : breaking
            ? done
              ? 'Undo slip'
              : 'Log slip'
            : done
              ? 'Unmark'
              : 'Check in'
        const button = (
          <button
            key={key}
            type="button"
            className="habit-cell"
            data-state={
              breaking
                ? done
                  ? 'slip'
                  : clean
                    ? 'clean'
                    : 'open'
                : done
                  ? 'done'
                  : 'open'
            }
            data-current={current}
            aria-label={`${action} ${habit.title} ${date}`}
            aria-pressed={done}
            title={`${format(day, 'EEE d MMM')} · ${clean ? 'Clean day · ' : ''}${action}`}
            onClick={
              breaking && !done
                ? undefined
                : () =>
                    void toggle({
                      habitId: habit._id,
                      date: key,
                      completed: !done,
                    }).catch((e: Error) => toast.error(e.message))
            }
          >
            <span className="habit-stamp">
              {current ? (
                breaking ? (
                  done ? (
                    'Undo slip'
                  ) : (
                    'Log slip'
                  )
                ) : done ? (
                  <>
                    <Check size={16} /> Done
                  </>
                ) : (
                  <>
                    <Plus size={16} /> {extra ? 'Add extra' : 'Check in'}
                  </>
                )
              ) : done && breaking ? (
                <X size={16} />
              ) : done || clean ? (
                <Check size={16} strokeWidth={2.5} />
              ) : (
                <Minus size={12} />
              )}
            </span>
            {!current && (
              <span className="habit-weekday">{format(day, 'EEEEE')}</span>
            )}
          </button>
        )
        return breaking && !done ? (
          <SlipLogger
            key={key}
            habitId={habit._id}
            date={key}
            today={today}
            open={logging === key}
            onOpenChange={(open) => setLogging(open ? key : null)}
          >
            {button}
          </SlipLogger>
        ) : (
          button
        )
      })}
    </li>
  )
}
