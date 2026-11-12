import { ConvexError, v } from 'convex/values'
import { subDays } from 'date-fns'
import { internalQuery } from '../_generated/server'
import { moneyLinkFor } from '../money/model'
import { linkFor } from '../notes/model'
import { localDay } from '../planner/model'
import { planOverview } from '../planner/queries'
import { nextDay } from '../planner/rank'
import { find } from '../sync/model'
import { allRecords, isLive } from '../sync/replica'
import { bySubtaskOrder } from '../todos/order'
import { timeZoneOf } from '../wrapped/model'
import { clockOf, dueText, replicaFor } from './model'
import type { RecordData, Replica } from '../sync/replica'
import type { Doc } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'

/**
 * What MCP agents read, as the owner's records with their local IDs (the
 * IDs every write tool takes). Times are on the owner's clock.
 */

const PRIORITY = { high: 0, medium: 1, low: 2, none: 3 }

function view(records: Replica, todo: RecordData, timeZone: string) {
  const list = todo.listId ? records[todo.listId] : undefined
  const workspace = list?.workspaceId ? records[list.workspaceId] : undefined
  const subtasks = allRecords(records).filter(
    (r) => r.kind === 'subTasks' && r.todoId === todo.id && !r.deleted,
  )
  return {
    id: todo.id,
    title: todo.title ?? '',
    status: todo.status ?? 'pending',
    priority: todo.priority ?? 'none',
    due: dueText(todo),
    recurrence: todo.recurrence ?? null,
    list: list
      ? {
          id: list.id,
          title: list.title ?? '',
          workspace: workspace?.title ?? '',
        }
      : null,
    subtasks: {
      done: subtasks.filter((s) => s.completed).length,
      total: subtasks.length,
    },
    reminders: (todo.reminders ?? []).map((at) => clockOf(at, timeZone)),
  }
}

async function context(ctx: QueryCtx, owner: string) {
  const records = await replicaFor(ctx, owner)
  const live = allRecords(records).filter((r) => isLive(records, r))
  return { records, live, timeZone: await timeZoneOf(ctx, owner) }
}

export const overview = internalQuery({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const { live, timeZone } = await context(ctx, owner)
    const open = (listId: string | null) =>
      live.filter(
        (r) =>
          r.kind === 'todos' &&
          (r.listId ?? null) === listId &&
          r.status !== 'completed',
      ).length
    return {
      today: localDay(timeZone, Date.now()),
      timeZone,
      inbox: { openTasks: open(null) },
      workspaces: live
        .filter((r) => r.kind === 'workspace')
        .map((workspace) => ({
          id: workspace.id,
          title: workspace.title ?? '',
          lists: live
            .filter((r) => r.kind === 'lists' && r.workspaceId === workspace.id)
            .map((list) => ({
              id: list.id,
              title: list.title ?? '',
              openTasks: open(list.id),
            })),
        })),
      habits: live.filter((r) => r.kind === 'habits').length,
      connected: {
        notes: !!(await linkFor(ctx, owner)),
        money: !!(await moneyLinkFor(ctx, owner)),
      },
    }
  },
})

export const todos = internalQuery({
  args: {
    owner: v.string(),
    listId: v.optional(v.string()),
    status: v.union(
      v.literal('open'),
      v.literal('pending'),
      v.literal('overdue'),
      v.literal('completed'),
      v.literal('all'),
    ),
    from: v.optional(v.string()),
    to: v.optional(v.string()),
    search: v.optional(v.string()),
    limit: v.number(),
  },
  handler: async (ctx, args) => {
    const { records, live, timeZone } = await context(ctx, args.owner)
    const words = args.search?.toLowerCase().trim()
    const matches = live.filter(
      (r) =>
        r.kind === 'todos' &&
        (args.listId === undefined || (r.listId ?? 'inbox') === args.listId) &&
        (args.status === 'all' ||
          (args.status === 'open'
            ? r.status !== 'completed'
            : r.status === args.status)) &&
        (!args.from || (!!r.dueDate && r.dueDate >= args.from)) &&
        (!args.to || (!!r.dueDate && r.dueDate <= args.to)) &&
        (!words ||
          (r.title ?? '').toLowerCase().includes(words) ||
          (r.description ?? '').toLowerCase().includes(words)),
    )
    matches.sort(
      (a, b) =>
        (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
        (a.dueTime ?? '').localeCompare(b.dueTime ?? '') ||
        PRIORITY[a.priority ?? 'none'] - PRIORITY[b.priority ?? 'none'],
    )
    return {
      total: matches.length,
      todos: matches
        .slice(0, args.limit)
        .map((todo) => view(records, todo, timeZone)),
    }
  },
})

export const todo = internalQuery({
  args: { owner: v.string(), todoId: v.string() },
  handler: async (ctx, { owner, todoId }) => {
    const { records, timeZone } = await context(ctx, owner)
    const todo = records[todoId]
    const row = (await find(ctx, 'todos', owner, todoId)) as Doc<'todos'> | null
    if (!todo || !row || todo.kind !== 'todos' || !isLive(records, todo))
      throw new ConvexError('No task with that ID')
    const edited = !!row.descriptionVersion
    return {
      ...view(records, todo, timeZone),
      // Once edited in the app's rich editor, the text lives in its document.
      description: edited ? null : (todo.description ?? null),
      descriptionEditedInApp: edited,
      completedAt: row.completedAt ? clockOf(row.completedAt, timeZone) : null,
      subtasks: allRecords(records)
        .filter(
          (r) => r.kind === 'subTasks' && r.todoId === todo.id && !r.deleted,
        )
        .sort(bySubtaskOrder)
        .map((s) => ({
          id: s.id,
          title: s.title ?? '',
          completed: !!s.completed,
          priority: s.priority ?? 'none',
          description: s.description ?? null,
          due: dueText(s),
          reminders: (s.reminders ?? []).map((at) => clockOf(at, timeZone)),
        })),
    }
  },
})

export const habits = internalQuery({
  args: { owner: v.string(), days: v.number() },
  handler: async (ctx, { owner, days }) => {
    const { live, timeZone } = await context(ctx, owner)
    const today = localDay(timeZone, Date.now())
    const since = localDay(timeZone, subDays(Date.now(), days - 1).getTime())
    const result = []
    for (const habit of live.filter((r) => r.kind === 'habits')) {
      const row = (await find(ctx, 'habits', owner, habit.id)) as Doc<'habits'>
      const logged = await ctx.db
        .query('habitCompletions')
        .withIndex('by_habitId_date', (q) =>
          q.eq('habitId', row._id).gte('completedDate', since),
        )
        .take(400)
      result.push({
        id: habit.id,
        title: habit.title ?? '',
        description: habit.description ?? null,
        goal: habit.goal ?? 'build',
        frequency: habit.frequency ?? 'daily',
        category: habit.category ?? 'other',
        focus: !!habit.focus,
        reminder: habit.reminderTime
          ? { time: habit.reminderTime, days: habit.reminderDays ?? [] }
          : null,
        // Check-ins for a habit to build, slips for one to break.
        logged: logged
          .filter((c) => !c.deleted)
          .map((c) => ({
            date: c.completedDate,
            ...(c.reason ? { reason: c.reason } : {}),
          })),
      })
    }
    return { today, since, habits: result }
  },
})

const planView = (plan: Doc<'plans'> | null) =>
  plan && {
    id: plan._id,
    date: plan.date,
    status: plan.status,
    deep: plan.deep,
    important: plan.important,
    rest: plan.rest,
    candidates: plan.candidates.map((c) => ({
      key: c.key,
      title: c.title,
      priority: c.priority,
      dueDate: c.dueDate ?? null,
      location: c.location ?? (c.note ? `Notes › ${c.note.noteTitle}` : null),
      ...(c.note && !c.note.listId ? { needsList: c.note.noteId } : {}),
    })),
    habits: plan.habits,
  }

export const plans = internalQuery({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const timeZone = await timeZoneOf(ctx, owner)
    const today = localDay(timeZone, Date.now())
    const overview = await planOverview(ctx, owner, today, nextDay(today))
    return {
      settings: overview.settings,
      notesConnected: overview.connected,
      today: planView(overview.today),
      tomorrow: planView(overview.tomorrow),
    }
  },
})

export const plan = internalQuery({
  args: { owner: v.string(), planId: v.string() },
  handler: async (ctx, { owner, planId }) => {
    const id = ctx.db.normalizeId('plans', planId)
    const plan = id ? await ctx.db.get(id) : null
    if (!plan || plan.createdBy !== owner)
      throw new ConvexError('No plan with that ID')
    return plan
  },
})

export const timeZone = internalQuery({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => timeZoneOf(ctx, owner),
})

export const wraps = internalQuery({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const wraps = await ctx.db
      .query('wraps')
      .withIndex('by_createdBy_and_period_and_start', (q) =>
        q.eq('createdBy', owner),
      )
      .order('desc')
      .take(60)
    return wraps.map((w) => ({
      id: w._id,
      period: w.period,
      start: w.start,
      end: w.end,
    }))
  },
})

export const wrap = internalQuery({
  args: { owner: v.string(), wrapId: v.string() },
  handler: async (ctx, { owner, wrapId }) => {
    const id = ctx.db.normalizeId('wraps', wrapId)
    const wrap = id ? await ctx.db.get(id) : null
    if (!wrap || wrap.createdBy !== owner)
      throw new ConvexError('No wrap with that ID')
    const { _id, _creationTime, createdBy, ...rest } = wrap
    return { id: _id, ...rest }
  },
})

/** What the linked Notes and Money apps last sent for the calendar. */
export const linked = internalQuery({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const notes = await ctx.db
      .query('noteCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    const money = await ctx.db
      .query('moneyCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    return {
      notes: (await linkFor(ctx, owner))
        ? { datedTasks: notes?.tasks ?? [], listTasks: notes?.listTasks ?? [] }
        : null,
      money: (await moneyLinkFor(ctx, owner))
        ? {
            billsAndRepayments: money?.items ?? [],
            spendingLog: money?.log ?? null,
          }
        : null,
    }
  },
})
