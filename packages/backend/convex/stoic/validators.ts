import { v } from 'convex/values'
import type { Infer } from 'convex/values'

export const stoicStatusValidator = v.union(
  v.literal('pending'),
  v.literal('done'),
  v.literal('skipped'),
)

export const gradeValidator = v.union(
  v.literal('A'),
  v.literal('B'),
  v.literal('C'),
  v.literal('D'),
  v.literal('F'),
)

export const stoicSettingsFields = {
  createdBy: v.string(),
  timeZone: v.string(),
  /** When the day's challenge is pushed, `HH:mm` in `timeZone`. */
  morning: v.string(),
  /** When the evening review is nudged, `HH:mm` in `timeZone`. */
  evening: v.string(),
  nextMorningAt: v.number(),
  nextEveningAt: v.number(),
  /** Challenge IDs switched off in the library. */
  disabled: v.array(v.string()),
  /** Challenge IDs already given in this round; none repeats until all have come up. */
  used: v.array(v.string()),
}

/** One day's challenge, and the evening review of how the day went. */
export const stoicDayFields = {
  createdBy: v.string(),
  /** `yyyy-MM-dd`, on the user's clock. */
  date: v.string(),
  challengeId: v.string(),
  status: stoicStatusValidator,
  /** Each day allows one swap. */
  rerolled: v.boolean(),
  /** The A–F grade for how the day's setbacks were met. */
  grade: v.optional(gradeValidator),
  /** The setback journal: what went wrong today and how it was met. */
  journal: v.optional(v.string()),
  reviewedAt: v.optional(v.number()),
}

export type StoicStatus = Infer<typeof stoicStatusValidator>
