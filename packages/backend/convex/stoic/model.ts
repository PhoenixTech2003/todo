import { ConvexError } from 'convex/values'
import { nextRunAt } from '../planner/model'
import { quoteCommands } from '../quotes/model'
import { CHALLENGES, POINTS, challengeOf, gradeOf } from './challenges'
import { BOOK_QUOTES } from './quotes'
import type { Grade } from './challenges'
import type { Doc } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import type { StoicStatus } from './validators'

export const DEFAULT_MORNING = '07:00'
export const DEFAULT_EVENING = '21:00'
const MAX_JOURNAL = 4000
/** How far back the history reaches. */
const HISTORY_DAYS = 60
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export async function settingsOf(ctx: QueryCtx, owner: string) {
  return ctx.db
    .query('stoicSettings')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
}

export async function dayOf(ctx: QueryCtx, owner: string, date: string) {
  return ctx.db
    .query('stoicDays')
    .withIndex('by_createdBy_and_date', (q) =>
      q.eq('createdBy', owner).eq('date', date),
    )
    .unique()
}

/**
 * Gives a user Stoic settings the first time an app opens, with the book's
 * quotes among the focus breaks, and keeps the push times on their clock
 * when the time zone changes.
 */
export async function ensureStoic(
  ctx: MutationCtx,
  owner: string,
  timeZone: string,
) {
  const settings = await settingsOf(ctx, owner)
  if (settings?.timeZone === timeZone) return settings
  const now = Date.now()
  const morning = settings?.morning ?? DEFAULT_MORNING
  const evening = settings?.evening ?? DEFAULT_EVENING
  const times = {
    timeZone,
    nextMorningAt: nextRunAt(morning, timeZone, now),
    nextEveningAt: nextRunAt(evening, timeZone, now),
  }
  if (settings) {
    await ctx.db.patch(settings._id, times)
    return { ...settings, ...times }
  }
  const id = await ctx.db.insert('stoicSettings', {
    createdBy: owner,
    morning,
    evening,
    disabled: [],
    used: [],
    ...times,
  })
  await addBookQuotes(ctx, owner)
  return (await ctx.db.get(id))!
}

/** Adds the book's quotes that aren't among the user's quotes yet. */
async function addBookQuotes(ctx: MutationCtx, owner: string) {
  const known = new Set(
    (
      await ctx.db
        .query('quotes')
        .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
        .take(500)
    ).map((quote) => quote.text),
  )
  for (const quote of BOOK_QUOTES) {
    if (known.has(quote.text)) continue
    try {
      await quoteCommands.create(ctx, owner, quote)
    } catch {
      // The quote list is full; the challenges work without them.
      return
    }
  }
}

async function requireSettings(ctx: MutationCtx, owner: string) {
  return (await settingsOf(ctx, owner)) ?? (await ensureStoic(ctx, owner, 'UTC'))
}

/**
 * A challenge at random from those not yet given this round. When the round
 * is spent a new one begins, still never repeating `exclude`.
 */
export function pick(
  settings: Pick<Doc<'stoicSettings'>, 'disabled' | 'used'>,
  exclude?: string,
  random = Math.random,
) {
  const off = new Set(settings.disabled)
  const enabled = CHALLENGES.filter((c) => !off.has(c.id) && c.id !== exclude)
  if (!enabled.length) throw new ConvexError('Switch at least one other challenge on first')
  const used = new Set(settings.used)
  let pool = enabled.filter((c) => !used.has(c.id))
  let round = settings.used
  if (!pool.length) {
    pool = enabled
    round = []
  }
  const challenge = pool[Math.floor(random() * pool.length)]
  return { challengeId: challenge.id, used: [...round, challenge.id] }
}

const checkDate = (date: string) => {
  if (!DATE.test(date)) throw new ConvexError('Give the day as YYYY-MM-DD')
}

async function ownedDay(ctx: MutationCtx, owner: string, date: string) {
  checkDate(date)
  const day = await dayOf(ctx, owner, date)
  if (!day) throw new ConvexError('That day has no challenge yet')
  return day
}

/** The day's challenge, chosen the first time anything asks for it. */
export async function startDay(ctx: MutationCtx, owner: string, date: string) {
  checkDate(date)
  const existing = await dayOf(ctx, owner, date)
  if (existing) return existing
  const settings = await requireSettings(ctx, owner)
  const { challengeId, used } = pick(settings)
  await ctx.db.patch(settings._id, { used })
  const id = await ctx.db.insert('stoicDays', {
    createdBy: owner,
    date,
    challengeId,
    status: 'pending',
    rerolled: false,
  })
  return (await ctx.db.get(id))!
}

/** The challenge commands, shared by the app's screens and MCP agents. */
export const stoicCommands = {
  start: startDay,

  async setStatus(ctx: MutationCtx, owner: string, date: string, status: StoicStatus) {
    const day = await ownedDay(ctx, owner, date)
    await ctx.db.patch(day._id, { status })
  },

  /** Swaps the day's challenge once; the old one goes back into the round. */
  async reroll(ctx: MutationCtx, owner: string, date: string) {
    const day = await ownedDay(ctx, owner, date)
    if (day.rerolled) throw new ConvexError('You’ve already swapped today’s challenge')
    if (day.status !== 'pending')
      throw new ConvexError('Only a challenge you haven’t finished can be swapped')
    const settings = await requireSettings(ctx, owner)
    const { challengeId, used } = pick(
      { ...settings, used: settings.used.filter((id) => id !== day.challengeId) },
      day.challengeId,
    )
    await ctx.db.patch(settings._id, { used })
    await ctx.db.patch(day._id, { challengeId, rerolled: true })
    return challengeId
  },

  /** The evening review: a grade, and the day's setbacks. Unset fields stay. */
  async review(
    ctx: MutationCtx,
    owner: string,
    date: string,
    { grade, journal }: { grade?: Grade; journal?: string },
  ) {
    const day = await ownedDay(ctx, owner, date)
    const text = journal?.trim()
    if (text && text.length > MAX_JOURNAL)
      throw new ConvexError(`Keep the journal under ${MAX_JOURNAL} characters`)
    await ctx.db.patch(day._id, {
      ...(grade && { grade }),
      ...(journal !== undefined && { journal: text || undefined }),
      reviewedAt: Date.now(),
    })
  },

  async saveTimes(
    ctx: MutationCtx,
    owner: string,
    { morning, evening }: { morning?: string; evening?: string },
  ) {
    for (const time of [morning, evening])
      if (time !== undefined && !TIME.test(time))
        throw new ConvexError('Choose a time like 07:00')
    const settings = await requireSettings(ctx, owner)
    const now = Date.now()
    await ctx.db.patch(settings._id, {
      ...(morning && {
        morning,
        nextMorningAt: nextRunAt(morning, settings.timeZone, now),
      }),
      ...(evening && {
        evening,
        nextEveningAt: nextRunAt(evening, settings.timeZone, now),
      }),
    })
  },

  /** Switches a challenge in or out of the draw. */
  async setEnabled(ctx: MutationCtx, owner: string, challengeId: string, enabled: boolean) {
    if (!challengeOf(challengeId)) throw new ConvexError('No challenge with that ID')
    const settings = await requireSettings(ctx, owner)
    const disabled = settings.disabled.filter((id) => id !== challengeId)
    if (!enabled) disabled.push(challengeId)
    if (disabled.length >= CHALLENGES.length)
      throw new ConvexError('Keep at least one challenge on')
    await ctx.db.patch(settings._id, { disabled })
  },
}

/** Days in a row, up to `today`, whose challenge was done. Today counts only once done. */
export function streakOf(days: Array<Pick<Doc<'stoicDays'>, 'date' | 'status'>>, today: string) {
  const done = new Set(days.filter((d) => d.status === 'done').map((d) => d.date))
  let day = done.has(today) ? today : previousDay(today)
  let streak = 0
  while (done.has(day)) {
    streak++
    day = previousDay(day)
  }
  return streak
}

function previousDay(date: string) {
  const at = new Date(`${date}T12:00:00Z`)
  at.setUTCDate(at.getUTCDate() - 1)
  return at.toISOString().slice(0, 10)
}

const view = (day: Doc<'stoicDays'>) => ({
  date: day.date,
  challenge: challengeOf(day.challengeId) ?? null,
  status: day.status,
  rerolled: day.rerolled,
  grade: day.grade ?? null,
  journal: day.journal ?? null,
  reviewed: day.reviewedAt !== undefined,
})
export type StoicDayView = ReturnType<typeof view>

/** Everything the Stoic page shows; also what MCP agents read. */
export async function stoicOverview(ctx: QueryCtx, owner: string, today: string) {
  const settings = await settingsOf(ctx, owner)
  const days = await ctx.db
    .query('stoicDays')
    .withIndex('by_createdBy_and_date', (q) =>
      q.eq('createdBy', owner).lte('date', today),
    )
    .order('desc')
    .take(HISTORY_DAYS)
  const graded = days.filter((d) => d.grade)
  const off = new Set(settings?.disabled ?? [])
  const enabled = CHALLENGES.filter((c) => !off.has(c.id)).length
  const usedOn = (settings?.used ?? []).filter((id) => !off.has(id)).length
  const todayRow = days.find((d) => d.date === today)
  return {
    settings: settings && {
      morning: settings.morning,
      evening: settings.evening,
      timeZone: settings.timeZone,
      disabled: settings.disabled,
    },
    today: todayRow ? view(todayRow) : null,
    history: days.filter((d) => d.date < today).map(view),
    stats: {
      streak: streakOf(days, today),
      done: days.filter((d) => d.status === 'done').length,
      /** Average of the last 30 graded days, as a grade. */
      average: graded.length
        ? gradeOf(
            graded.slice(0, 30).reduce((sum, d) => sum + POINTS[d.grade!], 0) /
              Math.min(graded.length, 30),
          )
        : null,
      /** Challenges left before one can repeat. */
      left: Math.max(enabled - usedOn, 0),
      enabled,
    },
  }
}

