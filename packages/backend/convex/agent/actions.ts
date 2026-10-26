import { ConvexError, v } from 'convex/values'
import { internal } from '../_generated/api'
import { internalAction } from '../_generated/server'
import { markBillPaidFor } from '../money/actions'
import {
  completeNoteTaskFor,
  noteCalendarFor,
  rescheduleNoteTaskFor,
  transferNoteTaskFor,
} from '../notes/actions'
import { acceptPlan, draft, updateAcceptedPlan } from '../planner/actions'
import type { ActionCtx } from '../_generated/server'

/** The MCP agent tools that reach Notes or Money, or draft plans, as `owner`. */

const owner = v.string()
const DATE = /^\d{4}-\d{2}-\d{2}$/
const lists = v.optional(
  v.array(v.object({ noteId: v.string(), listId: v.string() })),
)

const timeZoneOf = (ctx: ActionCtx, owner: string): Promise<string> =>
  ctx.runQuery(internal.agent.queries.timeZone, { owner })

export const draftPlan = internalAction({
  args: { owner, date: v.string() },
  handler: async (ctx, { owner, date }) => {
    if (!DATE.test(date)) throw new ConvexError('Send the date as YYYY-MM-DD')
    await draft(ctx, { owner, date, notify: false })
  },
})

export const acceptPlanFor = internalAction({
  args: { owner, planId: v.id('plans'), lists },
  handler: async (ctx, { owner, planId, lists }) =>
    acceptPlan(ctx, owner, {
      planId,
      lists: lists ?? [],
      timeZone: await timeZoneOf(ctx, owner),
    }),
})

/** An accepted plan taking new tasks from Notes moves them into To-do now. */
export const updateAcceptedPlanFor = internalAction({
  args: {
    owner,
    planId: v.id('plans'),
    deep: v.array(v.string()),
    important: v.array(v.string()),
    rest: v.array(v.string()),
    lists,
  },
  handler: async (ctx, { owner, lists, ...slots }) =>
    updateAcceptedPlan(ctx, owner, {
      ...slots,
      lists: lists ?? [],
      timeZone: await timeZoneOf(ctx, owner),
    }),
})

export const noteCalendar = internalAction({
  args: { owner, from: v.string(), to: v.string() },
  handler: (ctx, { owner, ...args }) => noteCalendarFor(ctx, owner, args),
})

export const transferNoteTask = internalAction({
  args: { owner, noteId: v.string(), entryId: v.string() },
  handler: async (ctx, { owner, ...args }) =>
    transferNoteTaskFor(ctx, owner, {
      ...args,
      timeZone: await timeZoneOf(ctx, owner),
    }),
})

export const completeNoteTask = internalAction({
  args: {
    owner,
    noteId: v.string(),
    entryId: v.string(),
    completed: v.boolean(),
  },
  handler: (ctx, { owner, ...args }) => completeNoteTaskFor(ctx, owner, args),
})

export const rescheduleNoteTask = internalAction({
  args: {
    owner,
    noteId: v.string(),
    entryId: v.string(),
    dueDate: v.string(),
    dueTime: v.string(),
  },
  handler: (ctx, { owner, ...args }) => rescheduleNoteTaskFor(ctx, owner, args),
})

export const markBillPaid = internalAction({
  args: { owner, billId: v.string(), dueDate: v.string() },
  handler: (ctx, { owner, ...args }) => markBillPaidFor(ctx, owner, args),
})
