import { ConvexError, v } from 'convex/values'
import { subDays } from 'date-fns'
import { internalQuery } from '../_generated/server'
import { moneyLinkFor } from '../money/model'
import { linkFor } from '../notes/model'
import { remindersOf } from '../notifications/reminderTimes'
import { localDay } from '../planner/model'
import { planOverview } from '../planner/queries'
import { nextDay } from '../planner/rank'
import { find } from '../sync/model'
import { bySubtaskOrder } from '../todos/order'
import { isSilenced } from '../todos/silence'
import { timeZoneOf } from '../wrapped/model'
import { clockOf, dueText } from './model'
import type { ObjectType } from 'convex/values'
import type { Doc, Id } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'

/**
 * What MCP agents read, as the owner's records with their local IDs (the
 * IDs every write tool takes). Times are on the owner's clock.
 */

const PRIORITY = { high: 0, medium: 1, low: 2, none: 3 }

async function listFor(ctx: QueryCtx, owner: string, id: string) {
  const list = (await find(ctx, 'lists', owner, id)) as Doc<'lists'> | null
  if (!list || list.deleted) return null
  const workspace = await ctx.db.get(list.workspaceId)
  if (!workspace || workspace.deleted || workspace.createdBy !== owner)
    return null
  return {
    id: list.clientId ?? list._id,
    title: list.title,
    workspace: workspace.title,
  }
}

type TaskList = Awaited<ReturnType<typeof listFor>>

async function subtasksFor(ctx: QueryCtx, todo: Doc<'todos'>) {
  const rows = await ctx.db
    .query('subTasks')
    .withIndex('by_todo_id', (q) => q.eq('todoId', todo._id))
    .collect()
  return rows.filter((s) => s.createdBy === todo.createdBy && !s.deleted)
}

function view(todo: Doc<'todos'>, list: TaskList, timeZone: string) {
  return {
    id: todo.clientId ?? todo._id,
    title: todo.title,
    status: todo.status,
    priority: todo.priority,
    due: dueText(todo),
    recurrence: todo.recurrence ?? null,
    silenced: isSilenced(todo)
      ? { until: todo.silence.until ?? null }
      : null,
    list,
    reminders: remindersOf(todo).map((at) => clockOf(at, timeZone)),
  }
}

async function habitsFor(ctx: QueryCtx, owner: string) {
  const rows = await ctx.db
    .query('habits')
    .withIndex('sync_owner', (q) => q.eq('createdBy', owner))
    .collect()
  return rows.filter((row) => !row.deleted)
}

export const overview = internalQuery({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const [timeZone, workspaces, lists, todos, habits] = await Promise.all([
      timeZoneOf(ctx, owner),
      ctx.db
        .query('workspace')
        .withIndex('sync_owner', (q) => q.eq('createdBy', owner))
        .collect(),
      ctx.db
        .query('lists')
        .withIndex('sync_owner', (q) => q.eq('createdBy', owner))
        .collect(),
      todoRows(ctx, { owner, status: 'open' }),
      habitsFor(ctx, owner),
    ])
    const open = new Map<Id<'lists'> | undefined, number>()
    for (const todo of todos) {
      if (!todo.deleted) open.set(todo.listId, (open.get(todo.listId) ?? 0) + 1)
    }
    return {
      today: localDay(timeZone, Date.now()),
      timeZone,
      inbox: { openTasks: open.get(undefined) ?? 0 },
      workspaces: workspaces
        .filter((w) => !w.deleted)
        .map((workspace) => ({
          id: workspace.clientId ?? workspace._id,
          title: workspace.title,
          lists: lists
            .filter(
              (list) => !list.deleted && list.workspaceId === workspace._id,
            )
            .map((list) => ({
              id: list.clientId ?? list._id,
              title: list.title,
              openTasks: open.get(list._id) ?? 0,
            })),
        })),
      habits: habits.length,
      connected: {
        notes: !!(await linkFor(ctx, owner)),
        money: !!(await moneyLinkFor(ctx, owner)),
      },
    }
  },
})

const todoArgs = {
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
  silenced: v.optional(v.boolean()),
  limit: v.number(),
}

async function todoRows(
  ctx: QueryCtx,
  args: Omit<ObjectType<typeof todoArgs>, 'limit' | 'search' | 'silenced'>,
) {
  const { owner, status, from, to, listId } = args
  let list: Id<'lists'> | undefined
  if (listId !== undefined && listId !== 'inbox') {
    const row = (await find(ctx, 'lists', owner, listId)) as Doc<'lists'> | null
    if (!row || row.deleted) return []
    list = row._id
  }
  if (listId !== undefined && status === 'all') {
    return ctx.db
      .query('todos')
      .withIndex('by_list_id_createdBy', (q) =>
        q.eq('listId', list).eq('createdBy', owner),
      )
      .collect()
  }
  if (listId === undefined && (from || to)) {
    return ctx.db
      .query('todos')
      .withIndex('by_createdBy_dueDate', (q) => {
        const range = q.eq('createdBy', owner).gte('dueDate', from || '')
        return to ? range.lte('dueDate', to) : range
      })
      .collect()
  }
  if (status === 'all') {
    return ctx.db
      .query('todos')
      .withIndex('sync_owner', (q) => q.eq('createdBy', owner))
      .collect()
  }
  const statuses =
    status === 'open' ? (['pending', 'overdue'] as const) : [status]
  const groups = await Promise.all(
    statuses.map((state) =>
      ctx.db
        .query('todos')
        .withIndex('by_status_createdBy_listId', (q) => {
          const range = q.eq('status', state).eq('createdBy', owner)
          return listId === undefined ? range : range.eq('listId', list)
        })
        .collect(),
    ),
  )
  return groups.flat()
}

export const todos = internalQuery({
  args: todoArgs,
  handler: async (ctx, args) => {
    const words = args.search?.toLowerCase().trim()
    const lists = new Map<Id<'lists'>, TaskList>()
    const matches = []
    for (const row of await todoRows(ctx, args)) {
      if (row.deleted) continue
      if (args.silenced !== undefined && args.silenced !== isSilenced(row))
        continue
      if (
        args.status !== 'all' &&
        (args.status === 'open'
          ? row.status === 'completed'
          : row.status !== args.status)
      )
        continue
      if (args.from && (!row.dueDate || row.dueDate < args.from)) continue
      if (args.to && (!row.dueDate || row.dueDate > args.to)) continue
      if (
        words &&
        !row.title.toLowerCase().includes(words) &&
        !row.description?.toLowerCase().includes(words)
      )
        continue
      if (row.listId) {
        if (!lists.has(row.listId))
          lists.set(row.listId, await listFor(ctx, args.owner, row.listId))
        if (!lists.get(row.listId)) continue
      }
      matches.push(row)
    }
    matches.sort(
      (a, b) =>
        (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
        (a.dueTime ?? '').localeCompare(b.dueTime ?? '') ||
        PRIORITY[a.priority] - PRIORITY[b.priority] ||
        a._creationTime - b._creationTime,
    )
    // Count every match, but only fetch subtasks for the requested page.
    const timeZone = await timeZoneOf(ctx, args.owner)
    const todos = await Promise.all(
      matches.slice(0, args.limit).map(async (todo) => {
        const subtasks = await subtasksFor(ctx, todo)
        const list = todo.listId ? lists.get(todo.listId)! : null
        return {
          ...view(todo, list, timeZone),
          subtasks: {
            done: subtasks.filter((s) => s.completed).length,
            total: subtasks.length,
          },
        }
      }),
    )
    return { total: matches.length, todos }
  },
})

export const todo = internalQuery({
  args: { owner: v.string(), todoId: v.string() },
  handler: async (ctx, { owner, todoId }) => {
    const row = (await find(ctx, 'todos', owner, todoId)) as Doc<'todos'> | null
    if (!row || row.deleted) throw new ConvexError('No task with that ID')
    const list = row.listId ? await listFor(ctx, owner, row.listId) : null
    if (row.listId && !list) throw new ConvexError('No task with that ID')
    const [timeZone, subtasks] = await Promise.all([
      timeZoneOf(ctx, owner),
      subtasksFor(ctx, row),
    ])
    const edited = !!row.descriptionVersion
    return {
      ...view(row, list, timeZone),
      // Once edited in the app's rich editor, the text lives in its document.
      description: edited ? null : (row.description ?? null),
      descriptionEditedInApp: edited,
      completedAt: row.completedAt ? clockOf(row.completedAt, timeZone) : null,
      subtasks: subtasks.sort(bySubtaskOrder).map((s) => ({
        id: s.clientId ?? s._id,
        title: s.title,
        completed: s.completed,
        priority: s.priority ?? 'none',
        description: s.description ?? null,
        due: dueText(s),
        reminders: remindersOf(s).map((at) => clockOf(at, timeZone)),
      })),
    }
  },
})

export const habits = internalQuery({
  args: { owner: v.string(), days: v.number() },
  handler: async (ctx, { owner, days }) => {
    const timeZone = await timeZoneOf(ctx, owner)
    const today = localDay(timeZone, Date.now())
    const since = localDay(timeZone, subDays(Date.now(), days - 1).getTime())
    const result = []
    for (const habit of await habitsFor(ctx, owner)) {
      const logged = await ctx.db
        .query('habitCompletions')
        .withIndex('by_habitId_date', (q) =>
          q.eq('habitId', habit._id).gte('completedDate', since),
        )
        .take(400)
      result.push({
        id: habit.clientId ?? habit._id,
        title: habit.title,
        description: habit.description ?? null,
        goal: habit.goal ?? 'build',
        frequency: habit.frequency,
        category: habit.category,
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
