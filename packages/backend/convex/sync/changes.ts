import { isPastDue } from '../todos/due'
import { formatInTimeZone } from 'date-fns-tz'
import { nextOccurrenceDate, skippedOccurrence } from '../todos/recurrence'
import { isSilenced, resumed, silenceFor } from '../todos/silence'
import {
  reminderFields,
  remindersOf,
  shiftReminder,
} from '../notifications/reminderTimes'
import { cleanReason } from '../habits/slips'
import { allRecords, isLive } from './replica'
import type { SilenceLength } from '../todos/silence'
import type { Kind, RecordData, Replica } from './replica'

type DueFields = Pick<
  RecordData,
  'title' | 'dueDate' | 'priority' | 'recurrence'
> & {
  /** Push reminders; left out on an update, they stay as they were. */
  reminders?: Array<number>
}
export type ActionArgs = {
  createWorkspace: { title: string }
  updateWorkspaceDetails: { workspaceId: string; title: string }
  deleteWorkspace: { workspaceId: string }
  createList: { title: string; workspaceId: string }
  updatelistDetails: { listId: string; title: string }
  deleteList: { listId: string }
  createTodo: DueFields & { listId?: string }
  updateTodo: DueFields & { todoId: string }
  toggleTodoStatus: {
    todoId: string
    status: 'pending' | 'completed' | 'overdue'
  }
  moveTodoToList: { todoId: string; listId?: string }
  removeTodoFromDate: { todoId: string }
  /** Another day, keeping its time and its reminders' distance from it. */
  moveTodoToDate: { todoId: string; dueDate: string }
  /** A repeating todo jumps to its next date after today, without counting as done. */
  skipTodoOccurrence: { todoId: string }
  /** An overdue repeating todo jumps to its first date from today on. */
  catchUpTodo: { todoId: string }
  /** A repeating todo is not due again until the silence is over. */
  silenceTodo: { todoId: string; length: SilenceLength }
  /** Ends a silence early: it is due on its first date from today on. */
  resumeTodo: { todoId: string }
  deleteTodo: { todoId: string }
  /** Push reminders for the mobile app; an empty list clears them. */
  setTodoReminders: { todoId: string; reminders: Array<number> }
  addSubTask: {
    todoId: string
    title: string
    description?: string
    dueDate?: string
    priority?: RecordData['priority']
    reminders?: Array<number>
  }
  updateSubTask: {
    subTaskId: string
    title: string
    description?: string
    dueDate?: string
    /** Left out, the priority stays as it was. */
    priority?: RecordData['priority']
    /** Left out, the reminders stay as they were. */
    reminders?: Array<number>
  }
  /** Push reminders for the mobile app; an empty list clears them. */
  setSubTaskReminders: { subTaskId: string; reminders: Array<number> }
  toggleSubTask: { subTaskId: string; completed: boolean }
  /** Another day, keeping its time and its reminders' distance; '' clears it. */
  moveSubTaskToDate: { subTaskId: string; dueDate: string }
  deleteSubTask: { subTaskId: string }
  createHabit: {
    title: string
    description?: string
    frequency: 'daily' | 'weekly'
    category: NonNullable<RecordData['category']>
    /** A habit to break logs slips instead of check-ins, and is always daily. */
    goal?: 'build' | 'break'
  }
  /** On a habit to break, `completed` logs a slip; `reason` says what led to it. */
  toggleHabitCompletion: {
    habitId: string
    date: string
    completed: boolean
    reason?: string | null
  }
  /** Daily push reminder for the mobile app; a null time turns it off. */
  setHabitReminder: {
    habitId: string
    reminderTime: string | null
    reminderDays: Array<number> | null
  }
  deleteHabit: { habitId: string }
  /** One of the (at most 3) habits the daily plan's rest block uses. */
  setHabitFocus: { habitId: string; focus: boolean }
}
export type Patch = { id: string; kind: Kind; fields: Partial<RecordData> }
/**
 * Pure local transaction: every screen, sync write and MCP agent starts from
 * these changes. `zone` is the time zone new due dates are read in.
 */
export function changesFor<T extends keyof ActionArgs>(
  records: Replica,
  action: T,
  input: ActionArgs[T],
  id: string = crypto.randomUUID(),
  zone: string = Intl.DateTimeFormat().resolvedOptions().timeZone,
): Array<Patch> {
  const [type, a] = [action, input] as {
    [K in keyof ActionArgs]: [K, ActionArgs[K]]
  }[keyof ActionArgs]
  const changes: Array<Patch> = []
  const get = (key: string, kind?: Kind) => {
    const row = records[key]
    if (!row || !isLive(records, row) || (kind && row.kind !== kind))
      throw new Error('This item no longer exists')
    return row
  }
  const patch = (row: RecordData, fields: Partial<RecordData>) =>
    changes.push({ id: row.id, kind: row.kind, fields })
  const create = (kind: Kind, fields: Partial<RecordData>, key = id) =>
    changes.push({ id: key, kind, fields })
  const title = (value: unknown) => {
    if (typeof value !== 'string' || !value.trim() || value.length > 1000)
      throw new Error('Enter a title between 1 and 1000 characters')
    return value.trim()
  }
  const due = (value?: string | null) => ({
    dueDate: value ? value.slice(0, 10) : null,
    dueTime: value ? value.slice(11, 16) || null : null,
  })
  const remove = (row: RecordData) => {
    patch(row, { deleted: true })
    for (const child of allRecords(records)) {
      if (
        !child.deleted &&
        (child.workspaceId === row.id ||
          child.listId === row.id ||
          child.todoId === row.id ||
          child.habitId === row.id)
      )
        remove(child)
    }
  }
  /** The fields that move a todo's date, its reminders following. */
  const moveTo = (
    row: RecordData,
    dueDate: string,
    from = row.dueDate ?? row.silence?.dueDate,
  ): Partial<RecordData> => ({
    dueDate,
    ...(from &&
      reminderFields(
        remindersOf(row).map((at) => shiftReminder(at, from, dueDate)),
      )),
  })
  /** Ends a silence: back on its first date from today on. */
  const wake = (row: RecordData): Partial<RecordData> => {
    const next = resumed(row, Date.now(), zone)
    if (!next) return { silence: null }
    return {
      silence: null,
      recurrenceIndex: next.index,
      ...moveTo(row, next.dueDate),
    }
  }
  const complete = (record: RecordData, status: RecordData['status']) => {
    let row = record
    if (status === 'completed' && isSilenced(row)) {
      // Done during a silence without an end, it needs a date to repeat from.
      const awake = row.dueDate ? { silence: null } : wake(row)
      patch(row, { status, ...awake })
      row = { ...row, ...awake }
    } else patch(row, { status })
    if (status !== 'completed' || row.status === 'completed') return
    for (const child of allRecords(records))
      if (
        child.kind === 'subTasks' &&
        child.todoId === row.id &&
        !child.deleted
      )
        patch(child, { completed: true })
    if (row.recurrence && row.dueDate) {
      const index = row.recurrenceIndex ?? 0
      const next = nextOccurrenceDate(row.recurrence, row.dueDate, index)
      const root = row.seriesId ?? row.id
      const nextId = `recurrence:${root}:${index + 1}`
      if (next && !records[nextId])
        create(
          'todos',
          {
            title: row.title,
            description: row.description,
            listId: row.listId,
            priority: row.priority,
            recurrence: row.recurrence,
            recurrenceIndex: index + 1,
            seriesId: root,
            dueDate: next,
            dueTime: row.dueTime,
            timeZone: row.timeZone ?? zone,
            ...reminderFields(
              remindersOf(row).map((at) =>
                shiftReminder(at, row.dueDate!, next),
              ),
            ),
            status: 'pending',
          },
          nextId,
        )
    }
  }
  const settle = (
    parent: RecordData,
    changed: string,
    completed?: boolean,
    removed = false,
  ) => {
    const parts = allRecords(records).filter(
      (r) =>
        r.kind === 'subTasks' &&
        r.todoId === parent.id &&
        !r.deleted &&
        !(removed && r.id === changed),
    )
    if (!parts.length) return
    const done = parts.every((r) =>
      r.id === changed ? completed : r.completed,
    )
    const overdue = isPastDue(parent)
    complete(parent, done ? 'completed' : overdue ? 'overdue' : 'pending')
  }
  switch (type) {
    case 'createWorkspace':
      create('workspace', { title: title(a.title) })
      break
    case 'updateWorkspaceDetails':
      patch(get(a.workspaceId, 'workspace'), { title: title(a.title) })
      break
    case 'deleteWorkspace':
      remove(get(a.workspaceId, 'workspace'))
      break
    case 'createList':
      get(a.workspaceId, 'workspace')
      create('lists', { title: title(a.title), workspaceId: a.workspaceId })
      break
    case 'updatelistDetails':
      patch(get(a.listId, 'lists'), { title: title(a.title) })
      break
    case 'deleteList':
      remove(get(a.listId, 'lists'))
      break
    case 'createTodo':
    case 'updateTodo': {
      if (type === 'createTodo' && a.listId) get(a.listId, 'lists')
      // The description is its own document, edited on the todo's page.
      const fields = {
        title: title(a.title),
        ...due(a.dueDate),
        priority: a.priority ?? 'none',
        recurrence: a.dueDate ? (a.recurrence ?? null) : null,
        status: 'pending' as const,
        timeZone: zone,
      }
      if (type === 'createTodo')
        create('todos', {
          ...fields,
          listId: a.listId ?? null,
          recurrenceIndex: a.recurrence ? 0 : null,
          ...reminderFields(a.reminders ?? []),
        })
      else {
        const row = get(a.todoId, 'todos')
        // Silenced without an end, it has no date for a form to send back.
        if (
          isSilenced(row) &&
          !row.dueDate &&
          !a.dueDate &&
          a.recurrence !== null
        )
          fields.recurrence = a.recurrence ?? row.recurrence ?? null
        // Its silence holds unless it is given another day or stops repeating.
        const wakes =
          !!row.silence &&
          (!fields.recurrence || fields.dueDate !== (row.dueDate ?? null))
        patch(row, {
          ...fields,
          recurrenceIndex: fields.recurrence
            ? (row.recurrenceIndex ?? 0)
            : null,
          ...(wakes && { silence: null }),
          ...(a.reminders && reminderFields(a.reminders)),
        })
      }
      break
    }
    case 'toggleTodoStatus':
      complete(get(a.todoId, 'todos'), a.status)
      break
    case 'moveTodoToList':
      if (a.listId) get(a.listId, 'lists')
      patch(get(a.todoId, 'todos'), { listId: a.listId ?? null })
      break
    case 'removeTodoFromDate': {
      const row = get(a.todoId, 'todos')
      patch(row, {
        dueDate: null,
        dueTime: null,
        recurrence: null,
        recurrenceIndex: null,
        ...(row.silence && { silence: null }),
        status: row.status === 'overdue' ? 'pending' : row.status,
      })
      break
    }
    case 'moveTodoToDate': {
      const row = get(a.todoId, 'todos')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a.dueDate))
        throw new Error('Pick a day to move it to')
      patch(row, {
        ...moveTo(row, a.dueDate),
        ...(row.silence && { silence: null }),
        status:
          row.status === 'completed'
            ? 'completed'
            : isPastDue({
                  dueDate: a.dueDate,
                  dueTime: row.dueTime,
                  timeZone: row.timeZone ?? undefined,
                })
              ? 'overdue'
              : 'pending',
      })
      break
    }
    case 'skipTodoOccurrence':
    case 'catchUpTodo': {
      const row = get(a.todoId, 'todos')
      if (!row.recurrence || !row.dueDate || row.status === 'completed')
        throw new Error('Only an open repeating todo can be moved on')
      if (isSilenced(row))
        throw new Error('This todo is silenced. Resume it first')
      const today = formatInTimeZone(
        Date.now(),
        row.timeZone ?? zone,
        'yyyy-MM-dd',
      )
      const next = skippedOccurrence(
        row.recurrence,
        row.dueDate,
        row.recurrenceIndex ?? 0,
        today,
        type === 'catchUpTodo',
      )
      // The series has no day left to land on: skipping it ends it.
      if (!next) {
        remove(row)
        break
      }
      patch(row, {
        dueDate: next.dueDate,
        recurrenceIndex: next.index,
        ...reminderFields(
          remindersOf(row).map((at) =>
            shiftReminder(at, row.dueDate!, next.dueDate),
          ),
        ),
        // Caught up to today, its time may already have passed.
        status: isPastDue({
          dueDate: next.dueDate,
          dueTime: row.dueTime,
          timeZone: row.timeZone ?? undefined,
        })
          ? 'overdue'
          : 'pending',
      })
      break
    }
    case 'silenceTodo': {
      const row = get(a.todoId, 'todos')
      const next = silenceFor(row, a.length, Date.now(), zone)
      patch(row, {
        silence: next.silence,
        recurrenceIndex: next.index,
        status: 'pending',
        // Without an end it has no date; its reminders wait by the day it
        // was silenced from, which is where resuming moves them on from.
        ...moveTo(row, next.dueDate ?? next.silence.dueDate),
        ...(!next.dueDate && { dueDate: null }),
      })
      break
    }
    case 'resumeTodo': {
      const row = get(a.todoId, 'todos')
      if (!isSilenced(row)) throw new Error('This todo is not silenced')
      const awake = wake(row)
      patch(row, {
        ...awake,
        // Back on today, its time may already have passed.
        status: isPastDue({
          dueDate: awake.dueDate,
          dueTime: row.dueTime,
          timeZone: row.timeZone ?? undefined,
        })
          ? 'overdue'
          : 'pending',
      })
      break
    }
    case 'deleteTodo':
      remove(get(a.todoId, 'todos'))
      break
    case 'setTodoReminders':
      patch(get(a.todoId, 'todos'), reminderFields(a.reminders))
      break
    case 'addSubTask':
      get(a.todoId, 'todos')
      create('subTasks', {
        todoId: a.todoId,
        title: title(a.title),
        description: a.description ?? null,
        ...due(a.dueDate),
        priority: a.priority ?? 'none',
        completed: false,
        ...reminderFields(a.reminders ?? []),
      })
      break
    case 'updateSubTask':
      patch(get(a.subTaskId, 'subTasks'), {
        title: title(a.title),
        description: a.description ?? null,
        ...due(a.dueDate),
        ...(a.priority && { priority: a.priority }),
        ...(a.reminders && reminderFields(a.reminders)),
      })
      break
    case 'setSubTaskReminders':
      patch(get(a.subTaskId, 'subTasks'), reminderFields(a.reminders))
      break
    case 'toggleSubTask': {
      const row = get(a.subTaskId, 'subTasks')
      patch(row, { completed: a.completed })
      settle(get(row.todoId!, 'todos'), row.id, a.completed)
      break
    }
    case 'moveSubTaskToDate': {
      const row = get(a.subTaskId, 'subTasks')
      if (a.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(a.dueDate))
        throw new Error('Pick a day to move it to')
      const from = row.dueDate
      patch(row, {
        dueDate: a.dueDate || null,
        ...(!a.dueDate && { dueTime: null }),
        ...(from &&
          a.dueDate &&
          reminderFields(
            remindersOf(row).map((at) => shiftReminder(at, from, a.dueDate)),
          )),
      })
      break
    }
    case 'deleteSubTask': {
      const row = get(a.subTaskId, 'subTasks')
      remove(row)
      settle(get(row.todoId!, 'todos'), row.id, false, true)
      break
    }
    case 'createHabit':
      create('habits', {
        title: title(a.title),
        description: a.description ?? null,
        frequency: a.goal === 'break' ? 'daily' : a.frequency,
        category: a.category,
        ...(a.goal === 'break' && { goal: 'break' }),
      })
      break
    case 'deleteHabit':
      remove(get(a.habitId, 'habits'))
      break
    case 'setHabitReminder':
      patch(get(a.habitId, 'habits'), {
        reminderTime: a.reminderTime,
        reminderDays: a.reminderTime ? a.reminderDays : null,
        timeZone: zone,
      })
      break
    case 'setHabitFocus': {
      const habit = get(a.habitId, 'habits')
      if (a.focus && habit.goal === 'break')
        throw new Error('A habit to break has nothing to plan time for.')
      const focused = allRecords(records).filter(
        (r) =>
          r.kind === 'habits' &&
          r.focus &&
          r.id !== habit.id &&
          isLive(records, r),
      )
      if (a.focus && focused.length >= 3)
        throw new Error(
          'Three habits are already in focus. Take one out first.',
        )
      patch(habit, { focus: a.focus })
      break
    }
    case 'toggleHabitCompletion': {
      get(a.habitId, 'habits')
      const existing = allRecords(records).find(
        (r) =>
          r.kind === 'habitCompletions' &&
          r.habitId === a.habitId &&
          r.completedDate === a.date,
      )
      const reason =
        a.completed && a.reason !== undefined
          ? { reason: cleanReason(a.reason) }
          : {}
      if (existing) patch(existing, { deleted: !a.completed, ...reason })
      else
        create(
          'habitCompletions',
          {
            habitId: a.habitId,
            completedDate: a.date,
            deleted: !a.completed,
            ...reason,
          },
          `completion:${a.habitId}:${a.date}`,
        )
      break
    }
  }
  return changes
}
