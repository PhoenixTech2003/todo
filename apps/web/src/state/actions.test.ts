import { describe, expect, it } from 'vitest'
import { changesFor } from './actions'
import { selectors } from './selectors'
import type { ActionArgs } from './actions'
import type { Replica } from './model'

function local() {
  const records: Replica = {}
  const act = <T extends keyof ActionArgs>(
    action: T,
    args: ActionArgs[T],
    id = action as string,
  ) => {
    for (const change of changesFor(records, action, args, id))
      records[change.id] = {
        id: change.id,
        kind: change.kind,
        createdBy: 'owner',
        createdAt: Date.now(),
        updatedAt: 0,
        deleted: false,
        remoteId: '',
        writeId: '',
        ...records[change.id],
        ...change.fields,
      }
  }
  return { records, act }
}
describe('offline domain actions', () => {
  it('moves a todo to another day with its time and reminders', () => {
    const { records, act } = local()
    const reminder = new Date('2099-03-04T08:30').getTime()
    act(
      'createTodo',
      { title: 'Paint', dueDate: '2099-03-04T09:30', reminders: [reminder] },
      'task',
    )
    act('moveTodoToDate', { todoId: 'task', dueDate: '2099-03-06' })
    expect(records.task).toMatchObject({
      dueDate: '2099-03-06',
      dueTime: '09:30',
      status: 'pending',
      reminders: [new Date('2099-03-06T08:30').getTime()],
    })
    act('moveTodoToDate', { todoId: 'task', dueDate: '2000-01-01' })
    expect(records.task!.status).toBe('overdue')
    expect(() =>
      act('moveTodoToDate', { todoId: 'task', dueDate: 'tomorrow' }),
    ).toThrow()
  })
  it('moves tasks to Inbox and deletes the complete workspace tree locally', () => {
    const { records, act } = local()
    act('createWorkspace', { title: 'Work' }, 'workspace')
    act('createList', { title: 'Tasks', workspaceId: 'workspace' }, 'list')
    act('createTodo', { title: 'Task', listId: 'list' }, 'task')
    act('addSubTask', { title: 'Part', todoId: 'task' }, 'part')
    act('moveTodoToList', { todoId: 'task' })
    expect(selectors.GetInboxPendingTodos(records, {})).toHaveLength(1)
    act('moveTodoToList', { todoId: 'task', listId: 'list' })
    act('deleteWorkspace', { workspaceId: 'workspace' })
    expect(Object.values(records).every((row) => row!.deleted)).toBe(true)
    expect(selectors.getUserWorkspaces(records, {})).toHaveLength(0)
  })
  it('completes the parent from subtasks and creates only one next recurring task', () => {
    const { records, act } = local()
    act(
      'createTodo',
      {
        title: 'Recurring',
        dueDate: '2026-09-24T12:00',
        recurrence: { freq: 'daily', interval: 1 },
      },
      'task',
    )
    act('addSubTask', { title: 'Part', todoId: 'task' }, 'part')
    act('toggleSubTask', { subTaskId: 'part', completed: true })
    expect(records.task!.status).toBe('completed')
    expect(records['recurrence:task:1']!.dueDate).toBe('2026-09-25')
    act('toggleSubTask', { subTaskId: 'part', completed: false })
    act('toggleSubTask', { subTaskId: 'part', completed: true })
    expect(
      Object.values(records).filter((row) => row!.kind === 'todos'),
    ).toHaveLength(2)
  })
  it('recalculates habit completion, streak and XP locally and reverses a completion', () => {
    const { records, act } = local()
    act(
      'createHabit',
      { title: 'Walk', category: 'health', frequency: 'daily' },
      'habit',
    )
    for (const date of ['2026-09-23', '2026-09-24'])
      act('toggleHabitCompletion', { habitId: 'habit', date, completed: true })
    const habit = selectors.getHabitsWithStatus(records, {
      today: '2026-09-24',
    })[0]
    expect(habit.totalCompletions).toBe(2)
    expect(habit.currentStreak).toBe(2)
    expect(habit.completedToday).toBe(true)
    act('toggleHabitCompletion', {
      habitId: 'habit',
      date: '2026-09-24',
      completed: false,
    })
    expect(
      selectors.getHabitsWithStatus(records, { today: '2026-09-24' })[0]
        .completedToday,
    ).toBe(false)
  })
  it('keeps a weekly check-in through Sunday and resets on Monday', () => {
    const { records, act } = local()
    act(
      'createHabit',
      { title: 'Swim', frequency: 'weekly', category: 'health' },
      'swim',
    )
    act('toggleHabitCompletion', {
      habitId: 'swim',
      date: '2026-09-23',
      completed: true,
    })
    const met = (today: string) =>
      selectors.getHabitsWithStatus(records, { today })[0].checkedInThisWeek
    expect(met('2026-09-22')).toBe(false)
    expect(met('2026-09-27')).toBe(true)
    expect(met('2026-09-28')).toBe(false)
  })
  it('logs slips with reasons on a habit to break and keeps them out of check-ins', () => {
    const { records, act } = local()
    act(
      'createHabit',
      {
        title: 'Snooze',
        category: 'health',
        frequency: 'weekly',
        goal: 'break',
      },
      'quit',
    )
    act(
      'createHabit',
      { title: 'Walk', category: 'health', frequency: 'daily' },
      'walk',
    )
    records.quit!.createdAt = new Date('2026-09-20T09:00').getTime()
    expect(records.quit).toMatchObject({ goal: 'break', frequency: 'daily' })
    act('toggleHabitCompletion', {
      habitId: 'quit',
      date: '2026-09-21',
      completed: true,
      reason: '  Late   night ',
    })
    act('toggleHabitCompletion', {
      habitId: 'quit',
      date: '2026-09-22',
      completed: true,
      reason: 'late night',
    })
    act('toggleHabitCompletion', {
      habitId: 'walk',
      date: '2026-09-22',
      completed: true,
    })
    const quit = selectors
      .getHabitsWithStatus(records, { today: '2026-09-24' })
      .find((h) => h._id === 'quit')!
    // Clean on the 20th and 23rd; the 24th is still in play.
    expect(quit.currentStreak).toBe(1)
    expect(quit.earnedXp).toBe(20)
    expect(
      selectors.getActivityData(records, {
        startDate: '2026-09-01',
        endDate: '2026-09-30',
      }),
    ).toEqual({
      '2026-09-22': 1,
    })
    expect(
      selectors.getSlipReasons(records, { habitId: 'quit', query: 'LATE' }),
    ).toEqual([{ reason: 'late night', count: 2, lastUsed: '2026-09-22' }])
    expect(() =>
      act('setHabitFocus', { habitId: 'quit', focus: true }),
    ).toThrow()
  })
  it('sets reminders and carries a todo reminder to the next occurrence', () => {
    const { records, act } = local()
    act(
      'createTodo',
      {
        title: 'Weekly review',
        dueDate: '2026-10-02T09:00',
        recurrence: { freq: 'weekly', interval: 1 },
        reminders: [
          new Date('2026-10-02T08:50').getTime(),
          new Date('2026-10-01T09:00').getTime(),
        ],
      },
      'task',
    )
    act('updateTodo', {
      todoId: 'task',
      title: 'Weekly review',
      dueDate: '2026-10-02T09:00',
      recurrence: { freq: 'weekly', interval: 1 },
    })
    expect(records.task!.reminders).toEqual([
      new Date('2026-10-01T09:00').getTime(),
      new Date('2026-10-02T08:50').getTime(),
    ])
    expect(records.task!.reminderAt).toBe(
      new Date('2026-10-01T09:00').getTime(),
    )
    act('toggleTodoStatus', { todoId: 'task', status: 'completed' })
    expect(records['recurrence:task:1']!.reminders).toEqual([
      new Date('2026-10-08T09:00').getTime(),
      new Date('2026-10-09T08:50').getTime(),
    ])
    act('setTodoReminders', { todoId: 'task', reminders: [] })
    expect(records.task!.reminders).toEqual([])
    expect(records.task!.reminderAt).toBeNull()

    act(
      'createHabit',
      { title: 'Walk', category: 'health', frequency: 'daily' },
      'habit',
    )
    act('setHabitReminder', {
      habitId: 'habit',
      reminderTime: '07:00',
      reminderDays: [1, 3],
    })
    expect(records.habit!.reminderTime).toBe('07:00')
    expect(records.habit!.reminderDays).toEqual([1, 3])
    act('setHabitReminder', {
      habitId: 'habit',
      reminderTime: null,
      reminderDays: [1],
    })
    expect(records.habit!.reminderDays).toBeNull()
  })
})

describe('silenced tasks', () => {
  it('leave Upcoming, sink in their list and gather in Silenced', () => {
    const { records, act } = local()
    const today = '2099-01-01'
    const repeating = {
      dueDate: '2099-01-05',
      recurrence: { freq: 'weekly', interval: 1 } as const,
    }
    act('createTodo', { title: 'Loud', dueDate: '2099-01-07' }, 'loud')
    act('createTodo', { title: 'Quiet', priority: 'high', ...repeating }, 'a')
    act('createTodo', { title: 'Endless', priority: 'high', ...repeating }, 'b')
    act('addSubTask', { title: 'Part', todoId: 'a', dueDate: today }, 'part')
    act('silenceTodo', { todoId: 'b', length: { kind: 'always' } })
    act('silenceTodo', {
      todoId: 'a',
      length: { kind: 'until', date: '2099-01-14' },
    })
    const ids = (todos: Array<{ _id: string }>) => todos.map((t) => t._id)
    expect(ids(selectors.GetSilencedTodos(records, {}))).toEqual(['a', 'b'])
    expect(ids(selectors.GetAllUpcomingTodos(records, { today }))).toEqual([
      'loud',
    ])
    expect(ids(selectors.GetInboxPendingTodos(records, {}))[0]).toBe('loud')
    const day = { startDate: today, endDate: today }
    expect(selectors.getSubTasksForDateRange(records, day)).toHaveLength(0)
    act('resumeTodo', { todoId: 'a' })
    expect(ids(selectors.GetSilencedTodos(records, {}))).toEqual(['b'])
    expect(selectors.getSubTasksForDateRange(records, day)).toHaveLength(1)
  })
})
