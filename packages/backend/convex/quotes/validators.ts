import { v } from 'convex/values'
import { priorityValidator } from '../planner/validators'

export const quoteEdit = {
  text: v.optional(v.string()),
  /** Empty clears it. */
  author: v.optional(v.string()),
  priority: v.optional(priorityValidator),
  favourite: v.optional(v.boolean()),
}
