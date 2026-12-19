import { computeStats } from './stats'
import { previousOf } from './period'
import type { Range } from './period'
import type { Doc } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'
import type { Period } from './validators'

/** A generous ceiling on one person's rows of a kind. */
const MAX_ROWS = 8000

const owned = <K extends 'workspace' | 'lists' | 'todos' | 'subTasks' | 'habits'>(
  ctx: QueryCtx,
  kind: K,
  owner: string,
) =>
  // One index shape serves every synced table.
  ctx.db
    .query(kind as 'habits')
    .withIndex('sync_owner', (q) => q.eq('createdBy', owner))
    .take(MAX_ROWS) as unknown as Promise<Array<Doc<K>>>

/** The time zone the person's evening plan follows, which is where they live. */
export async function timeZoneOf(ctx: QueryCtx, owner: string) {
  const settings = await ctx.db
    .query('planSettings')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
  return settings?.timeZone ?? 'UTC'
}

/** Reads what a wrap needs for `range` and works out its stats. */
export async function statsFor(
  ctx: QueryCtx,
  owner: string,
  period: Period,
  range: Range,
  timeZone: string,
  now: number,
) {
  const previous = previousOf(period, range.start)
  const [todos, subTasks, lists, workspaces, habits] = await Promise.all([
    owned(ctx, 'todos', owner),
    owned(ctx, 'subTasks', owner),
    owned(ctx, 'lists', owner),
    owned(ctx, 'workspace', owner),
    owned(ctx, 'habits', owner),
  ])
  const completions = await ctx.db
    .query('habitCompletions')
    .withIndex('by_createdBy_date', (q) =>
      q
        .eq('createdBy', owner)
        .gte('completedDate', previous.start)
        .lte('completedDate', range.end),
    )
    .take(MAX_ROWS)
  const plans = await ctx.db
    .query('plans')
    .withIndex('by_createdBy_and_date', (q) =>
      q.eq('createdBy', owner).gte('date', range.start).lte('date', range.end),
    )
    // A year's worth of days.
    .take(366)
  const sessions = await ctx.db
    .query('pomodoroSessions')
    .withIndex('by_createdBy_and_date', (q) =>
      q
        .eq('createdBy', owner)
        .gte('date', previous.start)
        .lte('date', range.end),
    )
    .take(MAX_ROWS)
  const stoicDays = await ctx.db
    .query('stoicDays')
    .withIndex('by_createdBy_and_date', (q) =>
      q.eq('createdBy', owner).gte('date', range.start).lte('date', range.end),
    )
    .take(366)
  const noteEntries = await ctx.db
    .query('noteEntries')
    .withIndex('by_createdBy_and_entryId', (q) => q.eq('createdBy', owner))
    .take(MAX_ROWS)
  const calendar = await ctx.db
    .query('noteCalendars')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
  const noteTitles: Record<string, string> = {}
  for (const task of [...(calendar?.tasks ?? []), ...(calendar?.listTasks ?? [])])
    noteTitles[task.noteId] = task.noteTitle
  for (const plan of plans)
    for (const candidate of plan.candidates)
      if (candidate.note) noteTitles[candidate.note.noteId] = candidate.note.noteTitle

  return computeStats({
    period,
    range,
    previous,
    timeZone,
    now,
    todos,
    subTasks,
    lists,
    workspaces,
    habits,
    completions,
    plans,
    noteEntries,
    noteTitles,
    sessions,
    stoicDays,
  })
}

