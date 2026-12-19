import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'
import { tallyReasons } from '../habits/slips'
import { focusStats } from '../pomodoro/stats'
import { POINTS, gradeOf } from '../stoic/challenges'
import { daysOf, msOf, periodOf } from './period'
import type { Range } from './period'
import type { Doc } from '../_generated/dataModel'
import type { HabitCategory, Period, WrapStats } from './validators'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/**
 * Everything a wrap is worked out from. Pure on purpose: the cron that saves
 * a finished period and the live "so far" view read the same rows the same way.
 */
export type StatsInput = {
  period: Period
  range: Range
  previous: Range
  timeZone: string
  now: number
  todos: Array<Doc<'todos'>>
  subTasks: Array<Doc<'subTasks'>>
  lists: Array<Doc<'lists'>>
  workspaces: Array<Doc<'workspace'>>
  habits: Array<Doc<'habits'>>
  /** At least the completions of this period and the one before. */
  completions: Array<Doc<'habitCompletions'>>
  /** The plans for days in the period. */
  plans: Array<Doc<'plans'>>
  noteEntries: Array<Doc<'noteEntries'>>
  /** At least the focus blocks of this period and the one before. */
  sessions?: Array<Doc<'pomodoroSessions'>>
  /** The Stoic challenge days in the period. */
  stoicDays?: Array<Doc<'stoicDays'>>
  /** Note titles by note ID, as far as they are known. */
  noteTitles: Record<string, string>
}

const createdAt = (row: Doc<'todos'> | Doc<'subTasks'> | Doc<'habits'>) =>
  row.localCreatedAt ?? row._creationTime
/** Rows finished before `completedAt` existed fall back to their last edit. */
const doneAt = (todo: Doc<'todos'>) =>
  todo.status === 'completed'
    ? (todo.completedAt ?? todo.updatedAt ?? todo._creationTime)
    : undefined
const subDoneAt = (sub: Doc<'subTasks'>) =>
  sub.completed ? (sub.completedAt ?? sub.updatedAt ?? sub._creationTime) : undefined

/** The row's ID as other rows refer to it: the local ID when it has one. */
const localId = (row: { clientId?: string; _id: string }) => row.clientId ?? row._id

function count<T>(items: Array<T>, key: (item: T) => string | undefined) {
  const counts = new Map<string, number>()
  for (const item of items) {
    const k = key(item)
    if (k !== undefined) counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return counts
}

function top<T>(items: Array<T>, score: (item: T) => number) {
  let best: T | undefined
  for (const item of items)
    if (score(item) > 0 && (!best || score(item) > score(best))) best = item
  return best
}

function median(values: Array<number>) {
  if (!values.length) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/** The longest run of consecutive dates in a sorted, de-duplicated list. */
function longestRun(dates: Array<string>, all: Array<string>) {
  const done = new Set(dates)
  let best = 0
  let run = 0
  for (const date of all) {
    run = done.has(date) ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

export function computeStats(input: StatsInput): WrapStats {
  const { range, timeZone, now } = input
  const window = msOf(range, timeZone)
  const prevWindow = msOf(input.previous, timeZone)
  const days = daysOf(range)
  const today = formatInTimeZone(now, timeZone, 'yyyy-MM-dd')
  const within = (at: number | undefined, w = window) =>
    at !== undefined && at >= w.from && at < w.to
  const inRange = (date: string | undefined, r: Range = range) =>
    !!date && date >= r.start && date <= r.end
  /** 0 = Monday. */
  const weekday = (at: number) => Number(formatInTimeZone(at, timeZone, 'i')) - 1
  const localDay = (at: number) => formatInTimeZone(at, timeZone, 'yyyy-MM-dd')

  // ── What is still alive ──
  const liveWorkspaces = new Map(
    input.workspaces.filter((w) => !w.deleted).map((w) => [w._id as string, w]),
  )
  const liveLists = new Map(
    input.lists
      .filter((l) => !l.deleted && liveWorkspaces.has(l.workspaceId))
      .map((l) => [l._id as string, l]),
  )
  const isLive = (todo: Doc<'todos'>) =>
    !todo.deleted && (!todo.listId || liveLists.has(todo.listId))
  const todos = input.todos.filter(isLive)
  const todosById = new Map<string, Doc<'todos'>>()
  for (const todo of todos) {
    todosById.set(todo._id, todo)
    todosById.set(localId(todo), todo)
  }
  const subTasks = input.subTasks.filter(
    (sub) => !sub.deleted && todosById.has(sub.todoId),
  )
  const subtasksOf = count(subTasks, (sub) => sub.todoId)

  // ── Tasks ──
  const created = todos.filter((t) => within(createdAt(t)))
  const done = todos.filter((t) => within(doneAt(t)))
  const dueInRange = todos.filter((t) => inRange(t.dueDate))
  const priority = { high: 0, medium: 0, low: 0, none: 0 }
  for (const todo of done) priority[todo.priority]++

  let onTime = 0
  let late = 0
  for (const todo of done) {
    if (!todo.dueDate) continue
    const deadline =
      fromZonedTime(
        `${todo.dueDate}T${todo.dueTime ?? '23:59'}`,
        todo.timeZone ?? timeZone,
      ).getTime() + MINUTE
    if (doneAt(todo)! <= deadline) onTime++
    else late++
  }

  const byList = count(done, (t) => t.listId)
  const lists = [...byList]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, n]) => {
      const list = liveLists.get(id)!
      return {
        title: list.title,
        place: liveWorkspaces.get(list.workspaceId)?.title ?? '',
        count: n,
      }
    })
  const byWorkspace = count(done, (t) =>
    t.listId ? liveLists.get(t.listId)?.workspaceId : undefined,
  )
  const busiestWorkspace = top([...byWorkspace], ([, n]) => n)

  const active = todos.filter(
    (t) => within(createdAt(t)) || within(doneAt(t)) || inRange(t.dueDate),
  )
  const brokenDown = top(active, (t) => subtasksOf.get(t._id) ?? 0)

  // A series is named by its first occurrence's local ID.
  const seriesOf = (t: Doc<'todos'>) =>
    t.seriesId ?? (t.recurrence ? localId(t) : undefined)
  const series = new Map<string, { title: string; done: number; due: number }>()
  for (const todo of dueInRange) {
    const key = seriesOf(todo)
    if (!key) continue
    const entry = series.get(key) ?? { title: todo.title, done: 0, due: 0 }
    entry.due++
    if (todo.status === 'completed') entry.done++
    series.set(key, entry)
  }

  const byWeekday = Array<number>(7).fill(0)
  const byHour = Array<number>(24).fill(0)
  for (const todo of done) {
    const at = doneAt(todo)!
    byWeekday[weekday(at)]++
    byHour[Number(formatInTimeZone(at, timeZone, 'H'))]++
  }

  const dueTimes = count(
    todos.filter((t) => within(createdAt(t)) || inRange(t.dueDate)),
    (t) => t.dueTime,
  )
  const dueTime = top([...dueTimes], ([, n]) => n)?.[0]

  const durations = done
    .map((t) => ({ title: t.title, minutes: (doneAt(t)! - createdAt(t)) / MINUTE }))
    .filter((d) => d.minutes >= 0)
  const fastest = durations.reduce<(typeof durations)[number] | undefined>(
    (best, d) => (!best || d.minutes < best.minutes ? d : best),
    undefined,
  )
  const slowest = durations.reduce<(typeof durations)[number] | undefined>(
    (best, d) => (!best || d.minutes > best.minutes ? d : best),
    undefined,
  )
  const round = (d: (typeof durations)[number] | undefined) =>
    d && { title: d.title, minutes: Math.round(d.minutes) }

  const moved = top(active, (t) => t.dueMoves ?? 0)
  const open = todos.filter((t) => t.status !== 'completed' && createdAt(t) < window.to)
  const oldest = open.reduce<Doc<'todos'> | undefined>(
    (best, t) => (!best || createdAt(t) < createdAt(best) ? t : best),
    undefined,
  )

  // ── Habits ──
  const habits = input.habits.filter((h) => !h.deleted && h.goal !== 'break')
  const habitsById = new Map<string, Doc<'habits'>>()
  for (const habit of habits) {
    habitsById.set(habit._id, habit)
    habitsById.set(localId(habit), habit)
  }
  const completions = input.completions.filter(
    (c) => !c.deleted && habitsById.has(c.habitId),
  )
  const current = completions.filter((c) => inRange(c.completedDate))
  const before = completions.filter((c) => inRange(c.completedDate, input.previous))
  const perDay = count(current, (c) => c.completedDate)
  const habitWeekday = Array<number>(7).fill(0)
  for (const c of current)
    habitWeekday[(new Date(`${c.completedDate}T12:00:00`).getDay() + 6) % 7]++

  // Days that could have been done: from the habit's first day up to today.
  const lastDay = today < range.end ? today : range.end
  const weeksIn = (from: string) =>
    new Set(
      days
        .filter((d) => d >= from && d <= lastDay)
        .map((d) => periodOf('week', d).start),
    )
  const perHabit = habits
    .map((habit) => {
      const first = localDay(createdAt(habit))
      const dates = current
        .filter((c) => c.habitId === habit._id && c.completedDate <= lastDay)
        .map((c) => c.completedDate)
      const possible =
        habit.frequency === 'daily'
          ? days.filter((d) => d >= first && d <= lastDay).length
          : weeksIn(first).size
      const doneUnits =
        habit.frequency === 'daily'
          ? new Set(dates).size
          : new Set(dates.map((d) => periodOf('week', d).start)).size
      return {
        habit,
        dates,
        row: {
          title: habit.title,
          category: habit.category,
          done: Math.min(doneUnits, possible),
          possible,
          focus: !!habit.focus,
        },
      }
    })
    .filter(({ row }) => row.possible > 0)
  perHabit.sort(
    (a, b) =>
      b.row.done / b.row.possible - a.row.done / a.row.possible ||
      b.row.done - a.row.done,
  )
  const categories = [
    ...count(current, (c) => habitsById.get(c.habitId)!.category),
  ]
    .sort((a, b) => b[1] - a[1])
    .map(([category, n]) => ({ category: category as HabitCategory, count: n }))
  const streak = top(
    perHabit
      .filter(({ habit }) => habit.frequency === 'daily')
      .map(({ habit, dates }) => ({
        title: habit.title,
        count: longestRun(dates, days),
      })),
    (s) => s.count,
  )
  const ever = top(
    habits.map((h) => ({ title: h.title, count: h.longestStreak })),
    (s) => s.count,
  )
  const improved = top(
    habits.map((h) => ({
      title: h.title,
      count:
        current.filter((c) => c.habitId === h._id).length -
        before.filter((c) => c.habitId === h._id).length,
    })),
    (s) => s.count,
  )
  const focused = perHabit.filter(({ row }) => row.focus)

  // ── Habits to break ──
  // A slip is a completion on such a habit; a clean day is a closed day without one.
  const breakers = input.habits.filter((h) => !h.deleted && h.goal === 'break')
  const breakerIds = new Set(breakers.flatMap((h) => [h._id as string, localId(h)]))
  const slips = input.completions.filter((c) => !c.deleted && breakerIds.has(c.habitId))
  const slipsNow = slips.filter((c) => inRange(c.completedDate))
  const closedDays = days.filter((d) => d < today)
  const perBreaker = breakers
    .map((habit) => {
      const first = localDay(createdAt(habit))
      const slipped = new Set(
        slipsNow.filter((c) => c.habitId === habit._id).map((c) => c.completedDate),
      )
      const open = closedDays.filter((d) => d >= first)
      let best = 0
      let run = 0
      for (const day of open) {
        run = slipped.has(day) ? 0 : run + 1
        best = Math.max(best, run)
      }
      return {
        title: habit.title,
        clean: open.filter((d) => !slipped.has(d)).length,
        possible: open.length,
        slips: slipped.size,
        best,
      }
    })
    .filter((h) => h.possible > 0 || h.slips > 0)
  perBreaker.sort(
    (a, b) =>
      (b.possible ? b.clean / b.possible : 0) - (a.possible ? a.clean / a.possible : 0) ||
      b.clean - a.clean,
  )

  // ── Plans ──
  const plans = input.plans.filter((p) => inRange(p.date))
  const accepted = plans.filter((p) => p.status === 'accepted')
  const acceptedDays = accepted.map((p) => p.date)
  let planned = 0
  let doneOnDay = 0
  let plannedDone = 0
  let deep = 0
  let deepHigh = 0
  let rest = 0
  let restDone = 0
  const doneOn = new Set(
    completions.map((c) => `${localId(habitsById.get(c.habitId)!)}:${c.completedDate}`),
  )
  for (const plan of accepted) {
    for (const key of [...plan.deep, ...plan.important]) {
      const todo = key.startsWith('todo:') ? todosById.get(key.slice(5)) : undefined
      if (!todo) continue
      planned++
      const at = doneAt(todo)
      if (at !== undefined) plannedDone++
      if (at !== undefined && localDay(at) <= plan.date) doneOnDay++
    }
    for (const key of plan.deep) {
      deep++
      if (plan.candidates.find((c) => c.key === key)?.priority === 'high') deepHigh++
    }
    for (const id of plan.rest) {
      const habit = habitsById.get(id)
      if (!habit) continue
      rest++
      if (doneOn.has(`${localId(habit)}:${plan.date}`)) restDone++
    }
  }

  // ── Notes ──
  const sent = input.noteEntries
    .map((entry) => ({
      entry,
      todo: entry.todoId ? todosById.get(entry.todoId) : undefined,
    }))
    .filter(({ todo }) => todo && within(createdAt(todo)))
  const byNote = count(sent, ({ entry }) => entry.noteId)
  const topNote = top([...byNote], ([, n]) => n)

  return {
    tasks: {
      created: created.length,
      completed: done.length,
      completedPrev: todos.filter((t) => within(doneAt(t), prevWindow)).length,
      deleted: input.todos.filter((t) => t.deleted && within(t.updatedAt)).length,
      due: dueInRange.length,
      dueDone: dueInRange.filter((t) => t.status === 'completed').length,
      priority,
      highCreated: created.filter((t) => t.priority === 'high').length,
      highDone: priority.high,
      overdue: todos.filter((t) =>
        t.overdueAt !== undefined
          ? within(t.overdueAt)
          : t.status === 'overdue' && inRange(t.dueDate),
      ).length,
      onTime,
      late,
      inbox: created.filter((t) => !t.listId).length,
      filed: created.filter((t) => t.listId).length,
      lists,
      workspace: busiestWorkspace && {
        title: liveWorkspaces.get(busiestWorkspace[0])!.title,
        count: busiestWorkspace[1],
      },
      subtasksDone: subTasks.filter((sub) => within(subDoneAt(sub))).length,
      subtasksPerTask: created.length
        ? Math.round(
            (created.reduce((sum, t) => sum + (subtasksOf.get(t._id) ?? 0), 0) /
              created.length) *
              10,
          ) / 10
        : 0,
      mostBrokenDown: brokenDown && {
        title: brokenDown.title,
        count: subtasksOf.get(brokenDown._id)!,
      },
      series: [...series.values()].sort((a, b) => b.due - a.due).slice(0, 3),
      byWeekday,
      byHour,
      dueTime,
      typicalMinutes: (() => {
        const typical = median(durations.map((d) => d.minutes))
        return typical === undefined ? undefined : Math.round(typical)
      })(),
      fastest: round(fastest),
      slowest: round(slowest),
      mostMoved: moved && { title: moved.title, count: moved.dueMoves! },
      oldestOpen: oldest && {
        title: oldest.title,
        days: Math.floor((now - createdAt(oldest)) / DAY),
      },
    },
    habits: {
      checkIns: current.length,
      checkInsPrev: before.length,
      active: habits.length,
      days: days.map((date) => ({ date, count: perDay.get(date) ?? 0 })),
      byWeekday: habitWeekday,
      perHabit: perHabit.map(({ row }) => row),
      categories,
      bestStreak: streak,
      longestEver: ever,
      mostImproved: improved,
      focus: {
        done: focused.reduce((sum, { row }) => sum + row.done, 0),
        possible: focused.reduce((sum, { row }) => sum + row.possible, 0),
      },
    },
    breaking: breakers.length
      ? {
          active: breakers.length,
          cleanDays: perBreaker.reduce((sum, h) => sum + h.clean, 0),
          slips: slipsNow.length,
          slipsPrev: slips.filter((c) => inRange(c.completedDate, input.previous)).length,
          perHabit: perBreaker,
          reasons: tallyReasons(
            slipsNow.map((c) => ({ reason: c.reason, date: c.completedDate })),
          )
            .slice(0, 5)
            .map(({ reason, count }) => ({ title: reason, count })),
        }
      : undefined,
    plans: {
      accepted: accepted.length,
      denied: plans.filter((p) => p.status === 'denied').length,
      ignored: plans.filter((p) => p.status === 'draft' && p.date < today).length,
      streak: longestRun(acceptedDays, days),
      planned,
      doneOnDay,
      done: plannedDone,
      deep,
      deepHigh,
      rest,
      restDone,
    },
    focus: focusStats(
      input.sessions ?? [],
      range,
      input.previous,
      (id) => input.lists.find((list) => list._id === id)?.title,
    ),
    stoic: stoicStats(
      (input.stoicDays ?? []).filter((d) => inRange(d.date)),
      days,
    ),
    notes: {
      sent: sent.length,
      finished: sent.filter(({ todo }) => todo!.status === 'completed').length,
      top: topNote && {
        title: input.noteTitles[topNote[0]] ?? 'A brainstorm note',
        count: topNote[1],
      },
    },
  }
}

function stoicStats(stoicDays: Array<Doc<'stoicDays'>>, days: Array<string>) {
  if (!stoicDays.length) return undefined
  const graded = stoicDays.filter((d) => d.grade)
  const done = stoicDays.filter((d) => d.status === 'done')
  return {
    given: stoicDays.length,
    done: done.length,
    skipped: stoicDays.filter((d) => d.status === 'skipped').length,
    reviewed: stoicDays.filter((d) => d.reviewedAt !== undefined).length,
    average: graded.length
      ? gradeOf(graded.reduce((sum, d) => sum + POINTS[d.grade!], 0) / graded.length)
      : undefined,
    streak: longestRun(
      done.map((d) => d.date),
      days,
    ),
  }
}

/** Whether the period had anything in it worth a story. */
export const hasActivity = ({ tasks, habits, breaking, plans, focus, stoic }: WrapStats) =>
  tasks.created +
    tasks.completed +
    tasks.deleted +
    habits.checkIns +
    (breaking ? breaking.cleanDays + breaking.slips : 0) +
    plans.accepted +
    (focus?.minutes ?? 0) +
    (stoic?.done ?? 0) >
  0
