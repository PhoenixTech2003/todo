import { ConvexError, v } from 'convex/values'
import { action, internalAction } from '../_generated/server'
import { internal } from '../_generated/api'
import { authComponent } from '../auth'
import { callNotes } from '../notes/actions'
import type { FunctionArgs } from 'convex/server'
import type { Infer } from 'convex/values'
import type { Id } from '../_generated/dataModel'
import type { ActionCtx } from '../_generated/server'
import type { NoteTasks } from './model'

/** The open brainstorming tasks in Notes; none when Notes can't be reached. */
async function noteTasks(ctx: ActionCtx, owner: string): Promise<Array<NoteTasks>> {
  try {
    const body = (await callNotes(ctx, owner, '/todo/tasks', {})) as {
      notes?: Array<NoteTasks>
    } | null
    return body?.notes ?? []
  } catch (error) {
    console.error('Unable to read tasks from Notes', error)
    return []
  }
}

export async function draft(
  ctx: ActionCtx,
  args: { owner: string; date: string; notify: boolean },
) {
  const notes = await noteTasks(ctx, args.owner)
  try {
    await ctx.runMutation(internal.planner.mutations.saveDraft, { ...args, notes })
  } catch (error) {
    if (!notes.length) throw error
    // A malformed answer from Notes should not cost the user their plan.
    console.error('Notes sent tasks the plan could not use', error)
    await ctx.runMutation(internal.planner.mutations.saveDraft, { ...args, notes: [] })
  }
}

export const generate = internalAction({
  args: { owner: v.string(), date: v.string(), notify: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await draft(ctx, args)
    return null
  },
})

/**
 * Drafts the plan for `date` now, today or tomorrow, replacing a draft or a
 * discarded plan. An accepted plan stays as it is.
 */
export const planTomorrow = action({
  args: { date: v.string() },
  returns: v.null(),
  handler: async (ctx, { date }) => {
    const user = await authComponent.getAuthUser(ctx)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ConvexError('Invalid date')
    await draft(ctx, { owner: user._id, date, notify: false })
    return null
  },
})

/**
 * Reads Notes' open tasks into a plan, draft or accepted, so the task
 * choosers offer what was brainstormed since the draft. Quietly does nothing
 * when Notes can't be reached.
 */
export const refreshNotes = action({
  args: { planId: v.id('plans') },
  returns: v.null(),
  handler: async (ctx, { planId }) => {
    const user = await authComponent.getAuthUser(ctx)
    try {
      const body = (await callNotes(ctx, user._id, '/todo/tasks', {})) as {
        notes?: Array<NoteTasks>
      } | null
      if (!body?.notes) return null
      await ctx.runMutation(internal.planner.mutations.mergeNotes, {
        owner: user._id,
        planId,
        notes: body.notes,
      })
    } catch (error) {
      console.error('Unable to bring Notes tasks into the plan', error)
    }
    return null
  },
})

/**
 * The brainstorming tasks among `keys`, read again from Notes so edits made
 * since the draft go across, with the list each one goes to.
 */
async function noteTransfers(
  ctx: ActionCtx,
  owner: string,
  keys: Array<string>,
  lists: Array<{ noteId: string; listId: string }>,
): Promise<CommitArgs['notes']> {
  // A planned Notes subtask goes across with its task.
  const picked = new Set(
    keys.flatMap((key) => {
      if (key.startsWith('note:')) return [key]
      if (!key.startsWith('notesub:')) return []
      const [, noteId, entryId] = key.split(':')
      return [`note:${noteId}:${entryId}`]
    }),
  )
  const chosen = new Map(lists.map((l) => [l.noteId, l.listId]))
  const notes: CommitArgs['notes'] = []
  if (!picked.size) return notes
  for (const note of await noteTasks(ctx, owner)) {
    const tasks = note.tasks.filter((t) => picked.has(`note:${note.noteId}:${t.entryId}`))
    if (!tasks.length) continue
    const listId = note.link?.listId ?? chosen.get(note.noteId)
    if (!listId)
      throw new ConvexError(`Choose a To-do list for “${note.noteTitle || 'Untitled'}”`)
    notes.push({ noteId: note.noteId, listId, chosen: !note.link, tasks })
  }
  return notes
}

type CommitArgs = FunctionArgs<typeof internal.planner.mutations.commitAccept>

async function commit(ctx: ActionCtx, args: CommitArgs) {
  const results = await ctx.runMutation(internal.planner.mutations.commitAccept, args)
  for (const result of results)
    await ctx.scheduler.runAfter(0, internal.notes.actions.pushTransferred, {
      owner: args.owner,
      ...result,
      attempt: 0,
    })
}

const listsValidator = v.array(v.object({ noteId: v.string(), listId: v.string() }))
type Lists = Infer<typeof listsValidator>
type Slots = { deep: Array<string>; important: Array<string>; rest: Array<string> }

export const accept = action({
  args: {
    planId: v.id('plans'),
    timeZone: v.string(),
    /** Lists chosen for brainstorming notes that had none. */
    lists: listsValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    await acceptPlan(ctx, user._id, args)
    return null
  },
})

export async function acceptPlan(
  ctx: ActionCtx,
  owner: string,
  args: { planId: Id<'plans'>; timeZone: string; lists: Lists },
) {
  const plan = await ctx.runQuery(internal.planner.queries.planById, {
    owner,
    planId: args.planId,
  })
  if (!plan) throw new ConvexError('Plan not found')
  await commit(ctx, {
    owner,
    planId: args.planId,
    timeZone: args.timeZone,
    notes: await noteTransfers(
      ctx,
      owner,
      [...plan.deep, ...plan.important],
      args.lists,
    ),
  })
}

/**
 * Saves new slots for an accepted plan that take tasks from Notes: they move
 * into To-do now, as accepting would have moved them.
 */
export const updateAccepted = action({
  args: {
    planId: v.id('plans'),
    timeZone: v.string(),
    deep: v.array(v.string()),
    important: v.array(v.string()),
    rest: v.array(v.string()),
    lists: listsValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    await updateAcceptedPlan(ctx, user._id, args)
    return null
  },
})

export async function updateAcceptedPlan(
  ctx: ActionCtx,
  owner: string,
  { planId, timeZone, lists, ...slots }: { planId: Id<'plans'>; timeZone: string; lists: Lists } & Slots,
) {
  await commit(ctx, {
    owner,
    planId,
    timeZone,
    slots,
    notes: await noteTransfers(
      ctx,
      owner,
      [...slots.deep, ...slots.important],
      lists,
    ),
  })
}
