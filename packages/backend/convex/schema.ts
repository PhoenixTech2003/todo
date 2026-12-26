import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'
import { recurrenceValidator } from './todos/recurrence'
import { silenceValidator } from './todos/silence'
import {
  candidateValidator,
  habitOptionValidator,
  planStatusValidator,
  priorityValidator,
} from './planner/validators'
import {
  noteCalendarTaskValidator,
  noteListTaskValidator,
} from './notes/validators'
import { moneyItemValidator, moneyLogValidator } from './money/validators'
import { releaseFields } from './releases/validators'
import { habitGoalValidator } from './sync/validators'
import { habitCategoryValidator, wrapFields } from './wrapped/validators'
import { settingsFields, timerFields } from './pomodoro/validators'
import { stoicDayFields, stoicSettingsFields } from './stoic/validators'

const syncFields = {
  clientId: v.optional(v.string()),
  updatedAt: v.optional(v.number()),
  deleted: v.optional(v.boolean()),
  lastWriteId: v.optional(v.string()),
  localCreatedAt: v.optional(v.number()),
}

export default defineSchema({
  syncHeads: defineTable({ createdBy: v.string(), version: v.number() }).index(
    'by_owner',
    ['createdBy'],
  ),
  syncReceipts: defineTable({
    createdBy: v.string(),
    writeId: v.string(),
  }).index('by_owner_write', ['createdBy', 'writeId']),
  workspace: defineTable({
    ...syncFields,
    title: v.string(),
    createdBy: v.string(),
  })
    .index('sync_owner', ['createdBy'])
    .index('sync_client', ['createdBy', 'clientId'])
    .index('sync_updated', ['createdBy', 'updatedAt'])
    .searchIndex('title', {
      searchField: 'title',
      filterFields: ['createdBy'],
    }),
  lists: defineTable({
    ...syncFields,
    title: v.string(),
    workspaceId: v.id('workspace'),
    createdBy: v.string(),
  })
    .index('sync_owner', ['createdBy'])
    .index('sync_client', ['createdBy', 'clientId'])
    .index('sync_updated', ['createdBy', 'updatedAt'])
    .searchIndex('title', {
      searchField: 'title',
      filterFields: ['createdBy', 'workspaceId'],
    })
    .index('workspaceId', ['workspaceId'])
    .index('createdBy_workspaceId', ['createdBy', 'workspaceId']),
  todos: defineTable({
    ...syncFields,
    listId: v.optional(v.id('lists')),
    markAsOverdueScheudledFunctionId: v.optional(v.id('_scheduled_functions')),
    /** When to send push reminders (epoch ms, ascending). Mobile devices only. */
    reminders: v.optional(v.array(v.number())),
    reminderScheduledFunctionIds: v.optional(
      v.array(v.id('_scheduled_functions')),
    ),
    /** The earliest of `reminders`, for app builds that know only one. */
    reminderAt: v.optional(v.number()),
    /** Legacy: the single pending reminder before `reminders`. */
    reminderScheduledFunctionId: v.optional(v.id('_scheduled_functions')),
    title: v.string(),
    /**
     * The plain-text description from before the rich editor. It seeds the
     * description document and is frozen once that document has history.
     */
    description: v.optional(v.string()),
    /** The latest sequence in `todoDescriptionChanges`. */
    descriptionVersion: v.optional(v.number()),
    status: v.union(
      v.literal('pending'),
      v.literal('completed'),
      v.literal('overdue'),
    ),
    dueDate: v.optional(v.string()),
    dueTime: v.optional(v.string()),
    /** How this entry repeats. Carried by every occurrence in the series. */
    recurrence: v.optional(recurrenceValidator),
    /** 0-based position of this entry in its series. */
    recurrenceIndex: v.optional(v.number()),
    /** Set while this repeating entry is silenced; see `todos/silence.ts`. */
    silence: v.optional(silenceValidator),
    seriesId: v.optional(v.string()),
    timeZone: v.optional(v.string()),
    priority: v.union(
      v.literal('high'),
      v.literal('medium'),
      v.literal('low'),
      v.literal('none'),
    ),
    /** When it was last completed; cleared when it is reopened. */
    completedAt: v.optional(v.number()),
    /** When it last fell overdue. */
    overdueAt: v.optional(v.number()),
    /** How many times its due date was pushed later. */
    dueMoves: v.optional(v.number()),
    createdBy: v.string(),
  })
    .index('sync_owner', ['createdBy'])
    .index('sync_client', ['createdBy', 'clientId'])
    .index('sync_updated', ['createdBy', 'updatedAt'])
    .searchIndex('title', {
      searchField: 'title',
      filterFields: ['listId', 'createdBy', 'status', 'priority', 'dueDate'],
    })
    .searchIndex('title_by_createdBy_status', {
      searchField: 'title',
      filterFields: ['createdBy', 'status', 'priority', 'dueDate'],
    })
    .index('by_listId', ['listId'])
    .index('by_list_id_createdBy', ['listId', 'createdBy'])
    .index('by_createdBy_status', ['createdBy', 'status'])
    .index('by_createdBy_status_dueDate', ['createdBy', 'status', 'dueDate'])
    .index('by_createdBy_dueDate', ['createdBy', 'dueDate'])
    .index('by_due_date', ['dueDate'])
    .index('by_status_createdBy_listId', ['status', 'createdBy', 'listId']),
  /**
   * A subtask is a task in its own right: it carries the same particulars a
   * todo does — a title, a note, a due date and a priority — but it belongs to a parent
   * and settles that parent's status when the last one is ticked off.
   */
  subTasks: defineTable({
    ...syncFields,
    todoId: v.id('todos'),
    title: v.string(),
    description: v.optional(v.string()),
    /** Orders it among its siblings, as a todo's priority does. */
    priority: v.optional(
      v.union(
        v.literal('high'),
        v.literal('medium'),
        v.literal('low'),
        v.literal('none'),
      ),
    ),
    dueDate: v.optional(v.string()),
    dueTime: v.optional(v.string()),
    completed: v.boolean(),
    /** When it was last ticked off; cleared when it is unticked. */
    completedAt: v.optional(v.number()),
    /** When to send push reminders (epoch ms, ascending). Mobile devices only. */
    reminders: v.optional(v.array(v.number())),
    reminderScheduledFunctionIds: v.optional(
      v.array(v.id('_scheduled_functions')),
    ),
    /** The earliest of `reminders`, for app builds that know only one. */
    reminderAt: v.optional(v.number()),
    /** Legacy: the single pending reminder before `reminders`. */
    reminderScheduledFunctionId: v.optional(v.id('_scheduled_functions')),
    createdBy: v.string(),
  })
    .index('sync_owner', ['createdBy'])
    .index('sync_client', ['createdBy', 'clientId'])
    .index('sync_updated', ['createdBy', 'updatedAt'])
    .index('by_todo_id', ['todoId'])
    .index('by_createdBy_dueDate', ['createdBy', 'dueDate']),
  /**
   * A todo's description as an append-only log of Automerge changes. Devices
   * merge it themselves; the server only orders and deduplicates.
   */
  todoDescriptionChanges: defineTable({
    todoId: v.id('todos'),
    hash: v.string(),
    sequence: v.number(),
    data: v.bytes(),
  })
    .index('by_todoId_and_hash', ['todoId', 'hash'])
    .index('by_todoId_and_sequence', ['todoId', 'sequence']),
  /** One row per installed mobile app; a user can have several devices. */
  expoPushTokens: defineTable({
    token: v.string(),
    createdBy: v.string(),
    platform: v.union(v.literal('ios'), v.literal('android')),
  })
    .index('by_createdBy', ['createdBy'])
    .index('by_token', ['token']),
  habits: defineTable({
    ...syncFields,
    title: v.string(),
    description: v.optional(v.string()),
    frequency: v.union(v.literal('daily'), v.literal('weekly')),
    category: habitCategoryValidator,
    /** A habit to break logs slips instead of check-ins. Absent means build. */
    goal: v.optional(habitGoalValidator),
    /** Daily reminder time, `HH:mm` in `timeZone`. */
    reminderTime: v.optional(v.string()),
    /** Weekdays to remind on, 0 = Sunday. Empty or absent means every day. */
    reminderDays: v.optional(v.array(v.number())),
    timeZone: v.optional(v.string()),
    /** One of the (at most 3) habits the daily plan's rest block uses. */
    focus: v.optional(v.boolean()),
    /** The pending reminder, so a stale scheduled run can tell it was replaced. */
    nextReminderAt: v.optional(v.number()),
    reminderScheduledFunctionId: v.optional(v.id('_scheduled_functions')),
    currentStreak: v.number(),
    longestStreak: v.number(),
    totalCompletions: v.number(),
    createdBy: v.string(),
  })
    .index('sync_owner', ['createdBy'])
    .index('sync_client', ['createdBy', 'clientId'])
    .index('sync_updated', ['createdBy', 'updatedAt']),
  habitCompletions: defineTable({
    ...syncFields,
    habitId: v.id('habits'),
    completedDate: v.string(),
    /** For a habit to break, what led to the slip. */
    reason: v.optional(v.string()),
    createdBy: v.string(),
  })
    .index('sync_owner', ['createdBy'])
    .index('sync_client', ['createdBy', 'clientId'])
    .index('sync_updated', ['createdBy', 'updatedAt'])
    .index('by_habitId', ['habitId'])
    .index('by_createdBy_date', ['createdBy', 'completedDate'])
    .index('by_habitId_date', ['habitId', 'completedDate']),
  /**
   * A user's connection to the Notes app. Each side holds the token it sends
   * and only a hash of the token it receives.
   */
  notesLinks: defineTable({
    createdBy: v.string(),
    /** The `state` Notes started the connection with. */
    state: v.string(),
    /** One-time code Notes exchanges for its token, until it is redeemed. */
    codeHash: v.optional(v.string()),
    codeExpiresAt: v.optional(v.number()),
    /** Hash of the token Notes sends to To-do. */
    tokenHash: v.optional(v.string()),
    /** The token To-do sends to Notes. */
    notesToken: v.optional(v.string()),
    connectedAt: v.optional(v.number()),
    /** The pending job that sends Notes a fresh calendar snapshot. */
    calendarPushId: v.optional(v.id('_scheduled_functions')),
  })
    .index('by_createdBy', ['createdBy'])
    .index('by_codeHash', ['codeHash'])
    .index('by_tokenHash', ['tokenHash']),
  /**
   * Notes' open brainstorming tasks for the calendar, as Notes last sent them.
   * Notes replaces the whole snapshot (at most 500 tasks) after each change.
   */
  noteCalendars: defineTable({
    createdBy: v.string(),
    tasks: v.array(noteCalendarTaskValidator),
    /** Missing until a Notes deployment that sends them pushes a snapshot. */
    listTasks: v.optional(v.array(noteListTaskValidator)),
    syncedAt: v.number(),
  }).index('by_createdBy', ['createdBy']),
  /**
   * A user's connection to the Money app, made the same way as the one to
   * Notes: Money starts it, To-do approves it with a one-time code.
   */
  moneyLinks: defineTable({
    createdBy: v.string(),
    state: v.string(),
    codeHash: v.optional(v.string()),
    codeExpiresAt: v.optional(v.number()),
    /** Hash of the token Money sends to To-do. */
    tokenHash: v.optional(v.string()),
    /** The token To-do sends to Money. */
    moneyToken: v.optional(v.string()),
    connectedAt: v.optional(v.number()),
  })
    .index('by_createdBy', ['createdBy'])
    .index('by_codeHash', ['codeHash'])
    .index('by_tokenHash', ['tokenHash']),
  /** Money's bills and loan repayments for the calendar, as Money last sent them. */
  moneyCalendars: defineTable({
    createdBy: v.string(),
    items: v.array(moneyItemValidator),
    log: v.optional(moneyLogValidator),
    syncedAt: v.number(),
  }).index('by_createdBy', ['createdBy']),
  /** The Android app the website offers, copied from its EAS build; only the newest is kept. */
  androidReleases: defineTable({
    ...releaseFields,
    storageId: v.id('_storage'),
    size: v.number(),
  }).index('by_builtAt', ['builtAt']),
  /** Which brainstorming entry in Notes a todo or subtask came from. */
  noteEntries: defineTable({
    createdBy: v.string(),
    noteId: v.string(),
    entryId: v.string(),
    todoId: v.optional(v.id('todos')),
    subTaskId: v.optional(v.id('subTasks')),
    /** The local ID a recurring todo's later occurrences carry as `seriesId`. */
    seriesRoot: v.optional(v.string()),
  })
    .index('by_createdBy_and_entryId', ['createdBy', 'entryId'])
    .index('by_createdBy_and_seriesRoot', ['createdBy', 'seriesRoot'])
    .index('by_todoId', ['todoId'])
    .index('by_subTaskId', ['subTaskId']),
  /** When the evening draft of tomorrow's 3-3-3 plan is made. */
  planSettings: defineTable({
    createdBy: v.string(),
    /** `HH:mm` in `timeZone`. */
    time: v.string(),
    timeZone: v.string(),
    nextRunAt: v.number(),
    /** When the next weekly or monthly wrap is due; unset means now. */
    wrapAt: v.optional(v.number()),
  })
    .index('by_createdBy', ['createdBy'])
    .index('by_nextRunAt', ['nextRunAt'])
    .index('by_wrapAt', ['wrapAt']),
  /**
   * One day's 3-3-3 plan: a deep-work task for the first three hours, three
   * important tasks for the next three and three focus habits for the last.
   */
  plans: defineTable({
    createdBy: v.string(),
    /** The planned day, `yyyy-MM-dd`. */
    date: v.string(),
    status: planStatusValidator,
    generatedAt: v.number(),
    /** Every eligible task when the draft was made, best first. */
    candidates: v.array(candidateValidator),
    habits: v.array(habitOptionValidator),
    /** Candidate keys, in order. */
    deep: v.array(v.string()),
    important: v.array(v.string()),
    /** Habit IDs, in order. */
    rest: v.array(v.string()),
  }).index('by_createdBy_and_date', ['createdBy', 'date']),
  /** A person's one pomodoro timer, shared by all their devices. */
  pomodoros: defineTable({
    createdBy: v.string(),
    ...timerFields,
    /** When the timer last moved; a command made before this came too late. */
    changedAt: v.optional(v.number()),
    /** Counts the commands applied, so a device can say which state it saw. */
    rev: v.optional(v.number()),
    /** The device behind the latest command, whose queue may build on it. */
    changedBy: v.optional(v.string()),
    /** The pending run that ends the current phase. */
    job: v.optional(v.id('_scheduled_functions')),
  }).index('by_createdBy', ['createdBy']),
  pomodoroSettings: defineTable({
    createdBy: v.string(),
    ...settingsFields,
  }).index('by_createdBy', ['createdBy']),
  /** One worked focus block, kept as it stood so later edits don't rewrite it. */
  pomodoroSessions: defineTable({
    createdBy: v.string(),
    /** A todo's local ID, which exists before the todo has synced. */
    taskId: v.optional(v.string()),
    taskTitle: v.optional(v.string()),
    listId: v.optional(v.id('lists')),
    seriesId: v.optional(v.string()),
    /** The day whose first 3 hours this counted towards, and that day's goal. */
    planDate: v.optional(v.string()),
    planTarget: v.optional(v.number()),
    startedAt: v.number(),
    /** Absent on the earliest sessions; pauses make it differ from the time worked. */
    endedAt: v.optional(v.number()),
    /** The local day it started on, in `timeZone`. */
    date: v.string(),
    timeZone: v.string(),
    /** Time actually worked, without pauses. */
    focusedMs: v.number(),
    outcome: v.union(v.literal('completed'), v.literal('stoppedEarly')),
  })
    .index('by_createdBy_and_date', ['createdBy', 'date'])
    .index('by_createdBy_and_taskId', ['createdBy', 'taskId'])
    .index('by_createdBy_and_seriesId', ['createdBy', 'seriesId'])
    .index('by_createdBy_and_planDate', ['createdBy', 'planDate']),
  /** Words to read on the focus page's breaks. */
  quotes: defineTable({
    createdBy: v.string(),
    text: v.string(),
    author: v.optional(v.string()),
    favourite: v.boolean(),
    /** Higher comes up more often. */
    priority: priorityValidator,
  }).index('by_createdBy', ['createdBy']),
  /** When a user's Stoic challenge and evening review arrive, and the round so far. */
  stoicSettings: defineTable(stoicSettingsFields)
    .index('by_createdBy', ['createdBy'])
    .index('by_nextMorningAt', ['nextMorningAt'])
    .index('by_nextEveningAt', ['nextEveningAt']),
  /** One row per day a Stoic challenge was given. */
  stoicDays: defineTable(stoicDayFields).index('by_createdBy_and_date', [
    'createdBy',
    'date',
  ]),
  /** The latest reminders, for the desktop app, which has no push service. */
  desktopAlerts: defineTable({
    createdBy: v.string(),
    title: v.string(),
    body: v.string(),
    data: v.record(v.string(), v.string()),
  }).index('by_createdBy', ['createdBy']),
  /** A finished week or month, summed up for the Wrapped story. */
  wraps: defineTable(wrapFields).index('by_createdBy_and_period_and_start', [
    'createdBy',
    'period',
    'start',
  ]),
})
