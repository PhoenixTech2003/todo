import { v } from 'convex/values'
import { internalMutation, internalQuery } from '../_generated/server'
import { localDay } from '../planner/model'
import { timeZoneOf } from '../wrapped/model'
import { CHALLENGES, GROUPS, KINDS, LEVELS } from '../stoic/challenges'
import { settingsOf, startDay, stoicCommands, stoicOverview } from '../stoic/model'
import { gradeValidator, stoicStatusValidator } from '../stoic/validators'
import type { QueryCtx } from '../_generated/server'

/** The daily Stoic challenge for MCP agents, through the app's own commands. */

const owner = v.string()
const date = v.optional(v.string())

async function today(ctx: QueryCtx, owner: string) {
  const timeZone =
    (await settingsOf(ctx, owner))?.timeZone ?? (await timeZoneOf(ctx, owner))
  return localDay(timeZone, Date.now())
}

export const overview = internalQuery({
  args: { owner },
  handler: async (ctx, { owner }) => {
    const date = await today(ctx, owner)
    const overview = await stoicOverview(ctx, owner, date)
    return { date, ...overview, history: overview.history.slice(0, 14) }
  },
})

export const library = internalQuery({
  args: {},
  handler: async () =>
    CHALLENGES.map((c) => ({
      id: c.id,
      group: GROUPS[c.group].title,
      kind: KINDS[c.kind],
      level: LEVELS[c.level],
      text: c.text,
    })),
})

export const start = internalMutation({
  args: { owner },
  handler: async (ctx, { owner }) => {
    await startDay(ctx, owner, await today(ctx, owner))
  },
})

export const setStatus = internalMutation({
  args: { owner, date, status: stoicStatusValidator },
  handler: async (ctx, { owner, date, status }) =>
    stoicCommands.setStatus(ctx, owner, date ?? (await today(ctx, owner)), status),
})

export const reroll = internalMutation({
  args: { owner },
  handler: async (ctx, { owner }) => {
    await stoicCommands.reroll(ctx, owner, await today(ctx, owner))
  },
})

export const review = internalMutation({
  args: { owner, date, grade: v.optional(gradeValidator), journal: v.optional(v.string()) },
  handler: async (ctx, { owner, date, ...review }) =>
    stoicCommands.review(ctx, owner, date ?? (await today(ctx, owner)), review),
})

export const settings = internalMutation({
  args: {
    owner,
    morning: v.optional(v.string()),
    evening: v.optional(v.string()),
    enable: v.optional(v.array(v.string())),
    disable: v.optional(v.array(v.string())),
  },
  handler: async (ctx, { owner, morning, evening, enable, disable }) => {
    await stoicCommands.saveTimes(ctx, owner, { morning, evening })
    for (const id of enable ?? []) await stoicCommands.setEnabled(ctx, owner, id, true)
    for (const id of disable ?? []) await stoicCommands.setEnabled(ctx, owner, id, false)
  },
})
