import { format, startOfWeek, subDays } from 'date-fns'
import { isPastDue } from '@todo/backend/convex/todos/due'
import { isSilenced } from '@todo/backend/convex/todos/silence'
import {
  byPriorityThenDue,
  bySubtaskOrder,
} from '@todo/backend/convex/todos/order'
import { computeHabitXp } from '@todo/backend/convex/habits/xp'
import {
  cleanRun,
  searchReasons,
  tallyReasons,
} from '@todo/backend/convex/habits/slips'
import { allRecords, isLive } from './model'
import type { Kind, RecordData, Replica } from './model'
import type { Doc } from '@todo/backend/convex/_generated/dataModel'
import type { HabitWithStatus, SubTask, Todo } from '@/types/global'

type Search = { searchTerm?: string; priority?: string; refreshKey?: number }
function doc<T extends Kind>(row: RecordData): Doc<T> {
  const value = Object.fromEntries(
    Object.entries(row).filter(([, fieldValue]) => fieldValue !== null),
  )
  return {
    ...value,
    _id: row.id,
    _creationTime: row.createdAt,
  } as unknown as Doc<T>
}
const rows = (r: Replica, kind: Kind) =>
  allRecords(r)
    .filter((row) => row.kind === kind && isLive(r, row))
    .sort((a, b) => b.createdAt - a.createdAt)
const match = (row: RecordData, args: Search) =>
  (!args.searchTerm ||
    (row.title ?? '')
      .toLocaleLowerCase()
      .includes(args.searchTerm.toLocaleLowerCase())) &&
  (!args.priority || args.priority === 'all' || row.priority === args.priority)
function progress(parts: Array<SubTask>) {
  const done = parts.filter((p) => p.completed).length
  return { total: parts.length, done, remaining: parts.length - done }
}
function todos(r: Replica, args: Search = {}) {
  const parts = rows(r, 'subTasks').map((row) => doc<'subTasks'>(row))
  return rows(r, 'todos')
    .filter((row) => match(row, args))
    .sort(byPriorityThenDue)
    .map((row) => {
      const list = row.listId ? r[row.listId] : undefined
      const workspace = list?.workspaceId ? r[list.workspaceId] : undefined
      const todo: Todo & { location: NonNullable<Todo['location']> } = {
        ...doc<'todos'>(row),
        subTasks: progress(parts.filter((part) => part.todoId === row.id)),
        location: {
          listId: list ? doc<'lists'>(list)._id : null,
          listTitle: list?.title ?? null,
          workspaceId: workspace ? doc<'workspace'>(workspace)._id : null,
          workspaceTitle: workspace?.title ?? null,
        },
      }
      if (todo.status === 'pending' && isPastDue(row)) todo.status = 'overdue'
      return todo
    })
}
const listTodos = (
  r: Replica,
  args: Search & { listId?: string },
  status: Todo['status'],
) => {
  const found = todos(r, args).filter(
    (t) => t.listId === args.listId && t.status === status,
  )
  // Silenced ones wait below everything that can be done now.
  const awake = found.filter((t) => !isSilenced(t))
  return awake.length === found.length
    ? found
    : [...awake, ...found.filter((t) => isSilenced(t))]
}
const completionRows = (r: Replica) => rows(r, 'habitCompletions')
const breaks = (r: Replica, habitId?: string | null) =>
  !!habitId && r[habitId]?.goal === 'break'
/** Marks on habits to build; a slip on a habit to break is not a check-in. */
const checkInRows = (r: Replica) =>
  completionRows(r).filter((row) => !breaks(r, row.habitId))
export const selectors = {
  getUserWorkspaces: (r: Replica, a: Search) =>
    rows(r, 'workspace')
      .filter((row) => match(row, a))
      .map((row) => doc<'workspace'>(row)),
  GetWorkspaceDetails: (r: Replica, a: { workspaceId: string }) =>
    r[a.workspaceId] && isLive(r, r[a.workspaceId]!)
      ? doc<'workspace'>(r[a.workspaceId]!)
      : null,
  GetWorkspaceLists: (r: Replica, a: Search & { workspaceId: string }) =>
    rows(r, 'lists')
      .filter((row) => row.workspaceId === a.workspaceId && match(row, a))
      .map((row) => doc<'lists'>(row)),
  GetUserListsForMove: (r: Replica, a: Search) =>
    rows(r, 'lists')
      .filter((row) => match(row, a))
      .map((row) => ({
        ...doc<'lists'>(row),
        workspaceTitle: r[row.workspaceId!]?.title ?? '',
      })),
  getTodo: (r: Replica, a: { todoId: string }) =>
    todos(r).find((t) => t._id === a.todoId) ?? null,
  /** Every task, for the app-wide search. */
  GetAllTodos: (r: Replica, a: Search) => todos(r, a),
  /** Every task not yet done, for the timer's task picker. */
  GetOpenTodos: (r: Replica, a: Search) =>
    todos(r, a).filter((t) => t.status !== 'completed'),
  GetListDetails: (r: Replica, a: { listId: string }) =>
    r[a.listId] && isLive(r, r[a.listId]!) ? doc<'lists'>(r[a.listId]!) : null,
  GetPendingTodos: (r: Replica, a: Search & { listId: string }) =>
    listTodos(r, a, 'pending'),
  GetCompletedTodos: (r: Replica, a: Search & { listId: string }) =>
    listTodos(r, a, 'completed'),
  GetOverDueTodos: (r: Replica, a: Search & { listId: string }) =>
    listTodos(r, a, 'overdue'),
  GetInboxPendingTodos: (r: Replica, a: Search) => listTodos(r, a, 'pending'),
  GetInboxCompletedTodos: (r: Replica, a: Search) =>
    listTodos(r, a, 'completed'),
  GetInboxOverdueTodos: (r: Replica, a: Search) => listTodos(r, a, 'overdue'),
  GetAllUpcomingTodos: (r: Replica, a: Search & { today: string }) =>
    todos(r, a).filter(
      (t) =>
        t.status === 'pending' &&
        t.dueDate &&
        t.dueDate >= a.today &&
        !isSilenced(t),
    ),
  /** Every silenced task, soonest back first; those without an end last. */
  GetSilencedTodos: (r: Replica, a: Search) =>
    todos(r, a)
      .filter((t) => isSilenced(t))
      .sort((x, y) =>
        (x.silence.until ?? '9999').localeCompare(y.silence.until ?? '9999'),
      ),
  GetAllOverdueTodos: (r: Replica, a: Search) =>
    todos(r, a).filter((t) => t.status === 'overdue'),
  getTodosByDate: (r: Replica, a: Search & { date: string }) => ({
    todos: todos(r, a).filter((t) => t.dueDate === a.date),
  }),
  getTodosForDateRange: (
    r: Replica,
    a: { startDate: string; endDate: string },
  ) => ({
    todos: todos(r).filter(
      (t) => t.dueDate && t.dueDate >= a.startDate && t.dueDate <= a.endDate,
    ),
  }),
  /**
   * Open subtasks of tasks not yet done, each with its todo, ordered as the
   * todo lists them, for the timer's task picker.
   */
  GetOpenSubTasks: (r: Replica) => {
    const parents = new Map(
      todos(r)
        .filter((t) => t.status !== 'completed')
        .map((t) => [t._id as string, t]),
    )
    return rows(r, 'subTasks')
      .filter((row) => !row.completed && row.todoId && parents.has(row.todoId))
      .sort(bySubtaskOrder)
      .map((row) => ({
        ...doc<'subTasks'>(row),
        parent: parents.get(row.todoId!)!,
      }))
  },
  /**
   * Subtasks with a day of their own in the range, each with its todo's
   * title, priority and place, for the calendars.
   */
  getSubTasksForDateRange: (
    r: Replica,
    a: { startDate: string; endDate: string },
  ) => {
    const parents = new Map(todos(r).map((t) => [t._id as string, t]))
    return rows(r, 'subTasks').flatMap((row) => {
      const parent = row.todoId ? parents.get(row.todoId) : undefined
      if (
        !parent ||
        !row.dueDate ||
        row.dueDate < a.startDate ||
        row.dueDate > a.endDate ||
        (!row.completed && isSilenced(parent))
      )
        return []
      return [{ ...doc<'subTasks'>(row), parent }]
    })
  },
  /** Whether each of a plan's todos and habits is done, for its day. */
  getPlanProgress: (
    r: Replica,
    a: { todoIds: Array<string>; habitIds: Array<string>; date: string },
  ) => {
    const done: Record<string, boolean> = {}
    // Todo and subtask IDs alike: a planned subtask is done when ticked.
    for (const id of a.todoIds) {
      const row = r[id]
      done[id] =
        !!row &&
        isLive(r, row) &&
        (row.kind === 'subTasks' ? !!row.completed : row.status === 'completed')
    }
    for (const id of a.habitIds) done[id] = false
    for (const row of allRecords(r))
      if (
        row.kind === 'habitCompletions' &&
        !row.deleted &&
        row.completedDate === a.date &&
        row.habitId &&
        row.habitId in done
      )
        done[row.habitId] = true
    return done
  },
  getSubTask: (r: Replica, a: { subTaskId: string }) => {
    const row = rows(r, 'subTasks').find((part) => part.id === a.subTaskId)
    return row ? doc<'subTasks'>(row) : null
  },
  GetAllSubtasks: (r: Replica, a: { todoId: string }) => {
    const subtasks = rows(r, 'subTasks')
      .filter((row) => row.todoId === a.todoId)
      .sort(bySubtaskOrder)
      .map((row) => doc<'subTasks'>(row))
    return { subtasks, progress: progress(subtasks) }
  },
  getHabitsWithStatus: (
    r: Replica,
    a: { today: string },
  ): Array<HabitWithStatus & { checkedInThisWeek: boolean }> => {
    const weekStart = format(
      startOfWeek(new Date(a.today + 'T12:00:00'), { weekStartsOn: 1 }),
      'yyyy-MM-dd',
    )
    const completions = completionRows(r)
    return rows(r, 'habits').map((row) => {
      const dates = [
        ...new Set(
          completions
            .filter((c) => c.habitId === row.id)
            .map((c) => c.completedDate!),
        ),
      ].sort()
      const done = new Set(dates)
      if (row.goal === 'break') {
        const run = cleanRun({
          createdAt: row.createdAt,
          slipDates: dates,
          today: a.today,
        })
        return {
          ...doc<'habits'>(row),
          totalCompletions: dates.length,
          currentStreak: run.current,
          checkedInThisWeek: false,
          longestStreak: run.longest,
          completedToday: done.has(a.today),
          ...computeHabitXp({
            frequency: 'daily',
            goal: 'break',
            totalCompletions: dates.length,
            createdAt: row.createdAt,
            completionDates: dates,
            today: a.today,
          }),
        }
      }
      let currentStreak = 0
      let day = new Date(`${a.today}T12:00:00`)
      if (!done.has(a.today)) day = subDays(day, 1)
      while (done.has(format(day, 'yyyy-MM-dd'))) {
        currentStreak++
        day = subDays(day, 1)
      }
      let longestStreak = 0,
        streak = 0,
        previous = ''
      for (const date of dates) {
        streak =
          previous ===
          format(subDays(new Date(`${date}T12:00:00`), 1), 'yyyy-MM-dd')
            ? streak + 1
            : 1
        longestStreak = Math.max(longestStreak, streak)
        previous = date
      }
      return {
        ...doc<'habits'>(row),
        totalCompletions: dates.length,
        currentStreak,
        longestStreak,
        checkedInThisWeek: dates.some(
          (date) => date >= weekStart && date <= a.today,
        ),
        completedToday: done.has(a.today),
        ...computeHabitXp({
          frequency: row.frequency!,
          totalCompletions: dates.length,
          createdAt: row.createdAt,
          completionDates: dates,
          today: a.today,
        }),
      }
    })
  },
  getActivityData: (r: Replica, a: { startDate: string; endDate: string }) => {
    const result: Record<string, number> = {}
    for (const row of checkInRows(r))
      if (row.completedDate! >= a.startDate && row.completedDate! <= a.endDate)
        result[row.completedDate!] = (result[row.completedDate!] ?? 0) + 1
    return result
  },
  getHabitCompletions: (
    r: Replica,
    a: { habitId: string; startDate: string; endDate: string },
  ) =>
    completionRows(r)
      .filter(
        (row) =>
          row.habitId === a.habitId &&
          row.completedDate! >= a.startDate &&
          row.completedDate! <= a.endDate,
      )
      .map((row) => row.completedDate!),
  /** A habit to break's slips in a range, newest first. */
  getSlips: (
    r: Replica,
    a: { habitId: string; startDate: string; endDate: string },
  ) =>
    completionRows(r)
      .filter(
        (row) =>
          row.habitId === a.habitId &&
          row.completedDate! >= a.startDate &&
          row.completedDate! <= a.endDate,
      )
      .map((row) => ({
        date: row.completedDate!,
        reason: row.reason ?? null,
        loggedAt: row.createdAt,
      }))
      .sort((x, y) => y.date.localeCompare(x.date)),
  /**
   * Reasons already given for slips, matching `query`: this habit's own
   * first, then those logged on the user's other habits to break.
   */
  getSlipReasons: (r: Replica, a: { habitId: string; query: string }) => {
    const slips = completionRows(r).filter((row) => breaks(r, row.habitId))
    const tally = (own: boolean) =>
      tallyReasons(
        slips
          .filter((row) => (row.habitId === a.habitId) === own)
          .map((row) => ({ reason: row.reason, date: row.completedDate! })),
      )
    const mine = tally(true)
    const seen = new Set(mine.map((t) => t.reason.toLocaleLowerCase()))
    return searchReasons(
      [
        ...mine,
        ...tally(false).filter((t) => !seen.has(t.reason.toLocaleLowerCase())),
      ],
      a.query,
    )
  },
}
