import { formatInTimeZone } from 'date-fns-tz'
import { daysOf } from '../wrapped/period'
import type { Range } from '../wrapped/period'
import type { Doc } from '../_generated/dataModel'
import type { FocusStats } from './validators'

const MINUTE = 60_000
const TOP = 8

type Session = Doc<'pomodoroSessions'>

const minutesOf = (sessions: Array<Session>) =>
  sessions.reduce((sum, s) => sum + s.focusedMs / MINUTE, 0)
const round = (minutes: number) => Math.round(minutes * 10) / 10

/** Pure, so the statistics page and a wrap read the sessions the same way. */
export function focusStats(
  sessions: Array<Session>,
  range: Range,
  previous: Range,
  listTitle: (id: string) => string | undefined,
): FocusStats {
  const within = (s: Session, r: Range) => s.date >= r.start && s.date <= r.end
  const current = sessions.filter((s) => within(s, range))
  const byDay = new Map<string, number>()
  const byHour = Array<number>(24).fill(0)
  const byWeekday = Array<number>(7).fill(0)
  const tasks = new Map<
    string,
    { title: string; latest: number; minutes: number; pomos: number }
  >()
  const lists = new Map<string, number>()
  const deep = new Map<string, { done: number; target: number }>()
  let unassigned = 0

  for (const session of current) {
    const minutes = session.focusedMs / MINUTE
    const pomos = session.outcome === 'completed' ? 1 : 0
    byDay.set(session.date, (byDay.get(session.date) ?? 0) + minutes)
    const { startedAt, timeZone } = session
    byHour[Number(formatInTimeZone(startedAt, timeZone, 'H'))] += minutes
    byWeekday[Number(formatInTimeZone(startedAt, timeZone, 'i')) - 1] += minutes
    if (session.listId)
      lists.set(session.listId, (lists.get(session.listId) ?? 0) + minutes)
    if (session.planDate) {
      const day = deep.get(session.planDate) ?? {
        done: 0,
        target: session.planTarget ?? 0,
      }
      deep.set(session.planDate, { ...day, done: day.done + pomos })
    }
    const key = session.seriesId ?? session.taskId
    if (!key) {
      unassigned += minutes
      continue
    }
    const task = tasks.get(key) ?? {
      title: session.taskTitle ?? 'A task',
      latest: 0,
      minutes: 0,
      pomos: 0,
    }
    task.minutes += minutes
    task.pomos += pomos
    // A task keeps the name it had most recently.
    if (session.startedAt > task.latest) {
      task.latest = session.startedAt
      task.title = session.taskTitle ?? task.title
    }
    tasks.set(key, task)
  }

  const days = daysOf(range)
  let streak = 0
  let run = 0
  for (const date of days) {
    run = byDay.has(date) ? run + 1 : 0
    streak = Math.max(streak, run)
  }
  return {
    minutes: round(minutesOf(current)),
    pomos: current.filter((s) => s.outcome === 'completed').length,
    stopped: current.filter((s) => s.outcome === 'stoppedEarly').length,
    minutesPrev: round(minutesOf(sessions.filter((s) => within(s, previous)))),
    activeDays: byDay.size,
    streak,
    days: days.map((date) => ({
      date,
      minutes: round(byDay.get(date) ?? 0),
    })),
    byHour: byHour.map(round),
    byWeekday: byWeekday.map(round),
    tasks: [...tasks.values()]
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, TOP)
      .map(({ title, minutes, pomos }) => ({
        title,
        minutes: round(minutes),
        pomos,
      })),
    lists: [...lists]
      .sort((a, b) => b[1] - a[1])
      .slice(0, TOP)
      .map(([id, minutes]) => ({
        title: listTitle(id) ?? 'A removed list',
        minutes: round(minutes),
      })),
    unassignedMinutes: round(unassigned),
    deepDays: deep.size,
    deepHit: [...deep.values()].filter((d) => d.target && d.done >= d.target)
      .length,
  }
}
