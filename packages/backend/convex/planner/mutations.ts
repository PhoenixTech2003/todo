import { ConvexError, v } from 'convex/values'
import { fromZonedTime } from 'date-fns-tz'
import { internalMutation, mutation } from '../_generated/server'
import { internal } from '../_generated/api'
import { authComponent } from '../auth'
import { entryRow, insertNoteTask, taskEntryValidator, transferredValidator } from '../notes/model'
import { bumpHead, deletedAncestor, find } from '../sync/model'
import { scheduleTodo } from '../todos/schedule'
import {
  DEFAULT_PLAN_TIME,
  MAX_CANDIDATES,
  allLive,
  habitOptions,
  isTimeZone,
  localDay,
  nextRunAt,
  noteCandidates,
  noteTasksValidator,
  planFor,
  todoCandidates,
  withLiveTodos,
} from './model'
import { SLOT_SIZE, draftSlots, nextDay, rank } from './rank'
import { fromNotes } from './edit'
import { ensureStoic } from '../stoic/model'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

async function settingsOf(ctx: MutationCtx, owner: string) {
  return ctx.db
    .query('planSettings')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
}

/**
 * When the next evening draft should start. If today's draft time has
 * already passed and tomorrow has no plan yet, that is now: the next cron
 * run drafts it and sends the notification.
 */
async function firstRunAt(
  ctx: MutationCtx,
  owner: string,
  time: string,
  timeZone: string,
) {
  const now = Date.now()
  const today = localDay(timeZone, now)
  const passed = fromZonedTime(`${today}T${time}`, timeZone).getTime() <= now
  if (passed && !(await planFor(ctx, owner, nextDay(today)))) return now
  return nextRunAt(time, timeZone, now)
}

/**
 * Gives every user an evening draft at 20:00 local time, and a Stoic
 * challenge each morning, from their first visit, and follows them when
 * their time zone changes.
 */
export const ensureSettings = mutation({
  args: { timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, { timeZone }) => {
    const user = await authComponent.getAuthUser(ctx)
    if (!isTimeZone(timeZone)) throw new ConvexError('Unknown time zone')
    // The Stoic challenge's pushes follow the same clock.
    await ensureStoic(ctx, user._id, timeZone)
    const settings = await settingsOf(ctx, user._id)
    if (settings?.timeZone === timeZone) return null
    const time = settings?.time ?? DEFAULT_PLAN_TIME
    const fields = {
      time,
      timeZone,
      nextRunAt: await firstRunAt(ctx, user._id, time, timeZone),
    }
    if (settings) await ctx.db.patch(settings._id, fields)
    else await ctx.db.insert('planSettings', { createdBy: user._id, ...fields })
    return null
  },
})

export const saveSettings = mutation({
  args: { time: v.string(), timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    await saveSettingsFor(ctx, user._id, args)
    return null
  },
})

export async function saveSettingsFor(
  ctx: MutationCtx,
  owner: string,
  { time, timeZone }: { time: string; timeZone: string },
) {
  if (!TIME.test(time)) throw new ConvexError('Choose a time like 20:00')
  if (!isTimeZone(timeZone)) throw new ConvexError('Unknown time zone')
  const fields = {
    time,
    timeZone,
    nextRunAt: await firstRunAt(ctx, owner, time, timeZone),
  }
  const settings = await settingsOf(ctx, owner)
  if (settings) await ctx.db.patch(settings._id, fields)
  else await ctx.db.insert('planSettings', { createdBy: owner, ...fields })
}

/** Every 15 minutes: start the drafts whose evening time has come. */
export const runDue = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now()
    const due = await ctx.db
      .query('planSettings')
      .withIndex('by_nextRunAt', (q) => q.lte('nextRunAt', now))
      .take(50)
    for (const settings of due) {
      await ctx.scheduler.runAfter(0, internal.planner.actions.generate, {
        owner: settings.createdBy,
        date: nextDay(localDay(settings.timeZone, now)),
        notify: true,
      })
      await ctx.db.patch(settings._id, {
        nextRunAt: nextRunAt(settings.time, settings.timeZone, now),
      })
    }
    if (due.length === 50)
      await ctx.scheduler.runAfter(0, internal.planner.mutations.runDue, {})
    return null
  },
})

/** Writes a fresh draft for `date`, unless that day's plan was accepted. */
export const saveDraft = internalMutation({
  args: {
    owner: v.string(),
    date: v.string(),
    notes: v.array(noteTasksValidator),
    notify: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { owner, date, notes, notify }) => {
    const existing = await planFor(ctx, owner, date)
    if (existing?.status === 'accepted') return null
    const candidates = rank(
      [...(await todoCandidates(ctx, owner)), ...noteCandidates(notes)],
      date,
    ).slice(0, MAX_CANDIDATES)
    const habits = habitOptions(await allLive(ctx, 'habits', owner))
    const plan = {
      createdBy: owner,
      date,
      status: 'draft' as const,
      generatedAt: Date.now(),
      candidates,
      habits,
      ...draftSlots(candidates),
      rest: habits
        .filter((h) => h.focus)
        .slice(0, SLOT_SIZE.rest)
        .map((h) => h.id),
    }
    if (existing) await ctx.db.replace(existing._id, plan)
    else await ctx.db.insert('plans', plan)
    if (notify && (plan.deep.length || plan.important.length || plan.rest.length))
      await ctx.scheduler.runAfter(0, internal.notifications.push.send, {
        owner,
        title: 'Tomorrow’s plan is ready',
        body: 'Review your 3-3-3 draft and accept it, change it or discard it.',
        categoryId: 'plan',
        data: { date },
      })
    return null
  },
})

/**
 * Puts Notes' open tasks, as they stand now, among a plan's candidates, so
 * ideas jotted down since its draft, or after it was accepted, can be picked.
 * Tasks already sent to To-do are left out: they are candidates as todos.
 */
export const mergeNotes = internalMutation({
  args: { owner: v.string(), planId: v.id('plans'), notes: v.array(noteTasksValidator) },
  returns: v.null(),
  handler: async (ctx, { owner, planId, notes }) => {
    const plan = await ctx.db.get(planId)
    if (!plan || plan.createdBy !== owner || plan.status === 'denied') return null
    const inToDo = new Map<string, boolean>()
    const fresh = []
    for (const candidate of noteCandidates(notes)) {
      // `note:<note>:<task>` and `notesub:<note>:<task>:<subtask>` alike.
      const entryId = candidate.key.split(':')[2]
      if (!inToDo.has(entryId)) {
        const row = await entryRow(ctx, owner, entryId)
        const todo = row?.todoId ? await ctx.db.get(row.todoId) : null
        inToDo.set(entryId, !!todo && !todo.deleted)
      }
      if (!inToDo.get(entryId)) fresh.push(candidate)
    }
    const keys = new Set(fresh.map((c) => c.key))
    const used = new Set([...plan.deep, ...plan.important])
    const candidates = rank(
      [
        // A planned Notes task that left its note stays until it is swapped.
        ...plan.candidates.filter(
          (c) => !fromNotes(c.key) || (used.has(c.key) && !keys.has(c.key)),
        ),
        ...fresh,
      ],
      plan.date,
    )
    if (JSON.stringify(candidates) !== JSON.stringify(plan.candidates))
      await ctx.db.patch(plan._id, { candidates })
    return null
  },
})

async function ownedPlan(ctx: MutationCtx, owner: string, planId: Id<'plans'>) {
  const plan = await ctx.db.get(planId)
  if (!plan || plan.createdBy !== owner) throw new ConvexError('Plan not found')
  return plan
}

async function ownedDraft(ctx: MutationCtx, owner: string, planId: Id<'plans'>) {
  const plan = await ownedPlan(ctx, owner, planId)
  if (plan.status !== 'draft')
    throw new ConvexError('Only a draft can be changed')
  return plan
}

/** Picked todos and subtasks without a due date fall due on the planned day. */
async function dueOnPlanDay(
  ctx: MutationCtx,
  owner: string,
  keys: Array<string>,
  date: string,
  timeZone: string | undefined,
) {
  for (const key of keys) {
    if (key.startsWith('sub:')) {
      const sub = (await find(ctx, 'subTasks', owner, key.slice(4))) as Doc<'subTasks'> | null
      if (sub && !sub.deleted && !sub.dueDate)
        await ctx.db.patch(sub._id, { dueDate: date, updatedAt: Date.now() })
      continue
    }
    if (!key.startsWith('todo:')) continue
    const todo = (await find(ctx, 'todos', owner, key.slice(5))) as Doc<'todos'> | null
    if (!todo || todo.deleted || todo.dueDate) continue
    await ctx.db.patch(todo._id, {
      dueDate: date,
      timeZone: todo.timeZone ?? timeZone,
      updatedAt: Date.now(),
    })
    await scheduleTodo(ctx, todo._id)
  }
}

const slotsArgs = {
  deep: v.array(v.string()),
  important: v.array(v.string()),
  rest: v.array(v.string()),
}
type Slots = { deep: Array<string>; important: Array<string>; rest: Array<string> }

/** Throws unless the slots fit the blocks with the plan's own tasks and habits. */
function checkSlots(plan: Doc<'plans'>, slots: Slots, todosOnly: boolean) {
  const keys = new Set(
    plan.candidates
      .filter(
        (c) => !todosOnly || c.key.startsWith('todo:') || c.key.startsWith('sub:'),
      )
      .map((c) => c.key),
  )
  const habits = new Set(plan.habits.map((h) => h.id))
  const tasks = [...slots.deep, ...slots.important]
  if (
    slots.deep.length > SLOT_SIZE.deep ||
    slots.important.length > SLOT_SIZE.important ||
    slots.rest.length > SLOT_SIZE.rest ||
    new Set(tasks).size !== tasks.length ||
    new Set(slots.rest).size !== slots.rest.length ||
    !tasks.every((key) => keys.has(key)) ||
    !slots.rest.every((id) => habits.has(id))
  )
    throw new ConvexError('That plan does not fit the 3-3-3 blocks')
}

/**
 * Swaps, picks, removals and reordering all save the slots whole. An
 * accepted plan stays editable here with tasks already in To-do; Notes'
 * tasks join it through `planner.actions.updateAccepted`.
 */
export const updateSlots = mutation({
  args: { planId: v.id('plans'), ...slotsArgs },
  returns: v.null(),
  handler: async (ctx, { planId, ...slots }) => {
    const user = await authComponent.getAuthUser(ctx)
    await updateSlotsFor(ctx, user._id, planId, slots)
    return null
  },
})

export async function updateSlotsFor(ctx: MutationCtx, owner: string, planId: Id<'plans'>, slots: Slots) {
  const plan = await withLiveTodos(ctx, await ownedPlan(ctx, owner, planId))
  if (plan.status === 'denied')
    throw new ConvexError('A discarded plan can’t be changed')
  const accepted = plan.status === 'accepted'
  checkSlots(plan, slots, accepted)
  await ctx.db.patch(plan._id, { ...slots, candidates: plan.candidates })
  if (accepted) {
    const before = new Set([...plan.deep, ...plan.important])
    const settings = await settingsOf(ctx, plan.createdBy)
    await dueOnPlanDay(
      ctx,
      plan.createdBy,
      [...slots.deep, ...slots.important].filter((key) => !before.has(key)),
      plan.date,
      settings?.timeZone,
    )
    await bumpHead(ctx, plan.createdBy)
  }
}

export const discard = mutation({
  args: { planId: v.id('plans') },
  returns: v.null(),
  handler: async (ctx, { planId }) => {
    const user = await authComponent.getAuthUser(ctx)
    await discardFor(ctx, user._id, planId)
    return null
  },
})

export async function discardFor(ctx: MutationCtx, owner: string, planId: Id<'plans'>) {
  const plan = await ownedDraft(ctx, owner, planId)
  await ctx.db.patch(plan._id, { status: 'denied' })
}

const noteTransferValidator = v.object({
  noteId: v.string(),
  listId: v.string(),
  /** Set when the list was chosen while accepting, so Notes keeps it. */
  chosen: v.boolean(),
  tasks: v.array(taskEntryValidator),
})

/**
 * Accepts a draft: brainstorming tasks become todos in their note's list,
 * picked tasks without a due date fall due on the planned day, and the
 * plan's note keys turn into the todos they became. With `slots`, saves new
 * slots for an accepted plan the same way, so it can take Notes' tasks too.
 */
export const commitAccept = internalMutation({
  args: {
    owner: v.string(),
    planId: v.id('plans'),
    timeZone: v.string(),
    notes: v.array(noteTransferValidator),
    slots: v.optional(v.object(slotsArgs)),
  },
  returns: v.array(
    v.object({
      noteId: v.string(),
      items: v.array(transferredValidator),
      link: v.optional(
        v.object({
          workspaceId: v.string(),
          workspaceTitle: v.string(),
          listId: v.string(),
          listTitle: v.string(),
        }),
      ),
    }),
  ),
  handler: async (ctx, { owner, planId, timeZone, notes, slots }) => {
    const plan = await withLiveTodos(ctx, await ctx.db.get(planId))
    if (!plan || plan.createdBy !== owner || plan.status !== (slots ? 'accepted' : 'draft'))
      throw new ConvexError(
        slots ? 'Only an accepted plan can be changed this way' : 'Only a draft can be accepted',
      )
    if (slots) checkSlots(plan, slots, false)
    const next = slots ?? { deep: plan.deep, important: plan.important, rest: plan.rest }
    const renamed = new Map<string, string>()
    /** Where each note's tasks were filed, by the list ID it was sent with. */
    const places = new Map<string, string>()
    const results = []
    for (const note of notes) {
      const list = (await find(ctx, 'lists', owner, note.listId)) as Doc<'lists'> | null
      if (!list || (await deletedAncestor(ctx, 'lists', list)))
        throw new ConvexError('Choose a To-do list that still exists')
      const items = []
      for (const task of note.tasks) {
        const item = await insertNoteTask(ctx, owner, {
          noteId: note.noteId,
          listId: list._id,
          timeZone,
          task,
          dueDate: plan.date,
        })
        renamed.set(`note:${note.noteId}:${task.entryId}`, `todo:${item.todoId}`)
        for (const sub of item.subtasks)
          renamed.set(
            `notesub:${note.noteId}:${task.entryId}:${sub.entryId}`,
            `sub:${sub.subTaskId}`,
          )
        items.push(item)
      }
      const workspace = await ctx.db.get(list.workspaceId)
      places.set(note.listId, workspace ? `${workspace.title} › ${list.title}` : list.title)
      results.push({
        noteId: note.noteId,
        items,
        link:
          note.chosen && workspace
            ? {
                workspaceId: workspace.clientId ?? workspace._id,
                workspaceTitle: workspace.title,
                listId: list.clientId ?? list._id,
                listTitle: list.title,
              }
            : undefined,
      })
    }

    const picked = [...next.deep, ...next.important]
    // Sent from the note itself since the draft: the plan keeps the todo.
    const fromNotes = (key: string) =>
      key.startsWith('note:') || key.startsWith('notesub:')
    for (const key of picked) {
      if (!fromNotes(key) || renamed.has(key)) continue
      const sub = key.startsWith('notesub:')
      const entry = await ctx.db
        .query('noteEntries')
        .withIndex('by_createdBy_and_entryId', (q) =>
          q.eq('createdBy', owner).eq('entryId', key.split(':')[sub ? 3 : 2]),
        )
        .unique()
      if (sub) {
        const row = entry?.subTaskId ? await ctx.db.get(entry.subTaskId) : null
        if (row && !row.deleted) renamed.set(key, `sub:${row.clientId ?? row._id}`)
        continue
      }
      const todo = entry?.todoId ? await ctx.db.get(entry.todoId) : null
      if (todo && !todo.deleted) renamed.set(key, `todo:${todo.clientId ?? todo._id}`)
    }
    if (slots && picked.some((key) => fromNotes(key) && !renamed.has(key)))
      throw new ConvexError('That task is no longer in Notes')
    const before = new Set(slots ? [...plan.deep, ...plan.important] : [])
    await dueOnPlanDay(
      ctx,
      owner,
      picked.filter((key) => !before.has(key)),
      plan.date,
      timeZone,
    )

    // A note task that left its note since the draft was made drops out.
    const rename = (keys: Array<string>) =>
      keys.flatMap((key) =>
        fromNotes(key) ? (renamed.has(key) ? [renamed.get(key)!] : []) : [key],
      )
    await ctx.db.patch(plan._id, {
      status: 'accepted',
      deep: rename(next.deep),
      important: rename(next.important),
      rest: next.rest,
      candidates: plan.candidates.map((c) => {
        const note = c.note && notes.find((n) => n.noteId === c.note!.noteId)
        if (!note) return c
        const location = places.get(note.listId) ?? c.location
        const key = renamed.get(c.key)
        // The note's other tasks know its list now, so it isn't asked again.
        if (!key) return { ...c, location, note: { ...c.note!, listId: note.listId } }
        const parent = c.parent && renamed.get(c.parent.key)
        return key.startsWith('sub:')
          ? {
              ...c,
              key,
              subTaskId: key.slice(4),
              location,
              ...(parent && { parent: { ...c.parent!, key: parent } }),
            }
          : { ...c, key, todoId: key.slice(5), location }
      }),
    })
    await bumpHead(ctx, owner)
    return results
  },
})
