import { v } from 'convex/values'
import type { Infer } from 'convex/values'

/** A Money bill or loan repayment with a due day, as Money sends it. */
export const moneyItemValidator = v.object({
  id: v.string(),
  kind: v.union(v.literal('bill'), v.literal('loan')),
  title: v.string(),
  dueDate: v.string(),
  /** Already formatted by Money, e.g. "MK 120,000". */
  amount: v.string(),
  income: v.boolean(),
  /** Posts in Money by itself, so there is nothing to mark. */
  autoPost: v.boolean(),
})
export type MoneyItem = Infer<typeof moneyItemValidator>

/** Whether today's spending is logged in Money, for the "log your spending" nudge. */
export const moneyLogValidator = v.object({
  date: v.string(),
  loggedToday: v.boolean(),
  streak: v.number(),
  reminderTime: v.string(),
})
