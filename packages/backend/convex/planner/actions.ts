import { ConvexError, v } from 'convex/values'
import { action, internalAction } from '../_generated/server'
import { internal } from '../_generated/api'
import { authComponent } from '../auth'
import { callNotes } from '../notes/actions'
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

async function draft(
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

export const accept = action({
  args: {
    planId: v.id('plans'),
    timeZone: v.string(),
    /** Lists chosen for brainstorming notes that had none. */
    lists: v.array(v.object({ noteId: v.string(), listId: v.string() })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    const plan = await ctx.runQuery(internal.planner.queries.planById, {
      owner: user._id,
      planId: args.planId,
    })
    if (!plan) throw new ConvexError('Plan not found')
    const picked = new Set(
      [...plan.deep, ...plan.important].filter((key) => key.startsWith('note:')),
    )
    const chosen = new Map(args.lists.map((l) => [l.noteId, l.listId]))
    const notes = []
    if (picked.size) {
      // Read the tasks again so edits made since the draft go across.
      for (const note of await noteTasks(ctx, user._id)) {
        const tasks = note.tasks.filter((t) =>
          picked.has(`note:${note.noteId}:${t.entryId}`),
        )
        if (!tasks.length) continue
        const listId = note.link?.listId ?? chosen.get(note.noteId)
        if (!listId)
          throw new ConvexError(
            `Choose a To-do list for “${note.noteTitle || 'Untitled'}”`,
          )
        notes.push({ noteId: note.noteId, listId, chosen: !note.link, tasks })
      }
    }
    const results = await ctx.runMutation(internal.planner.mutations.commitAccept, {
      owner: user._id,
      planId: args.planId,
      timeZone: args.timeZone,
      notes,
    })
    for (const result of results)
      await ctx.scheduler.runAfter(0, internal.notes.actions.pushTransferred, {
        owner: user._id,
        ...result,
        attempt: 0,
      })
    return null
  },
})
