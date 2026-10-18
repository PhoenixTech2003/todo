import { v } from 'convex/values'
import { internal } from '../_generated/api'
import { internalMutation, query } from '../_generated/server'
import { authComponent } from '../auth'
import { noteCalendarTaskValidator, noteListTaskValidator } from './validators'
import type { MutationCtx } from '../_generated/server'

/**
 * The two calendars stay live by mirroring: after a write each app sends the
 * other a snapshot of what it has due, which the other keeps and serves with
 * a reactive query.
 */

/** The first day of last month: due dates before it are not mirrored. */
export function calendarStart(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  return start.toISOString().slice(0, 10)
}

/**
 * Sends Notes a fresh snapshot a moment after a write. Writes made before it
 * goes share it; one made while it is being sent queues the next.
 */
export async function queueCalendarPush(ctx: MutationCtx, owner: string) {
  const link = await ctx.db
    .query('notesLinks')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
  if (!link?.connectedAt) return
  if (link.calendarPushId) {
    const job = await ctx.db.system.get(link.calendarPushId)
    if (job?.state.kind === 'pending') return
  }
  const calendarPushId = await ctx.scheduler.runAfter(
    1000,
    internal.notes.actions.pushCalendar,
    { owner, attempt: 0 },
  )
  await ctx.db.patch(link._id, { calendarPushId })
}

/** Keeps the snapshot Notes sent, unless a newer one already arrived. */
export const storeNoteCalendar = internalMutation({
  args: {
    owner: v.string(),
    tasks: v.array(noteCalendarTaskValidator),
    listTasks: v.optional(v.array(noteListTaskValidator)),
    takenAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { owner, tasks, listTasks, takenAt }) => {
    const current = await ctx.db
      .query('noteCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    if (!current)
      await ctx.db.insert('noteCalendars', { createdBy: owner, tasks, listTasks, syncedAt: takenAt })
    else if (current.syncedAt <= takenAt)
      await ctx.db.patch(current._id, { tasks, listTasks, syncedAt: takenAt })
    return null
  },
})

/** Notes' open brainstorming tasks, live; null until the first snapshot arrives. */
export const noteCalendar = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({ tasks: v.array(noteCalendarTaskValidator), syncedAt: v.number() }),
  ),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const snapshot = await ctx.db
      .query('noteCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', user._id))
      .unique()
    return snapshot ? { tasks: snapshot.tasks, syncedAt: snapshot.syncedAt } : null
  },
})
