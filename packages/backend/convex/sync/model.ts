import { ConvexError } from 'convex/values'
import { queueCalendarPush } from '../notes/calendar'
import {
  MAX_REMINDERS,
  isReminderDays,
  isReminderTime,
  remindersOf,
} from '../notifications/reminderTimes'
import { MAX_REASON_LENGTH } from '../habits/slips'
import type { kindValidator, recordValidator } from './validators'
import type { Infer } from 'convex/values'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import type { Doc } from '../_generated/dataModel'

export type Kind = Infer<typeof kindValidator>
export type SyncRecord = Infer<typeof recordValidator>
export const kinds: Array<Kind> = [
  'workspace',
  'lists',
  'todos',
  'subTasks',
  'habits',
  'habitCompletions',
]
export const allowed: Record<Kind, Array<string>> = {
  workspace: ['title'],
  lists: ['title', 'workspaceId'],
  todos: [
    'title',
    'description',
    'listId',
    'status',
    'priority',
    'dueDate',
    'dueTime',
    'recurrence',
    'recurrenceIndex',
    'silence',
    'seriesId',
    'timeZone',
    'reminderAt',
    'reminders',
  ],
  subTasks: [
    'title',
    'description',
    'todoId',
    'completed',
    'priority',
    'dueDate',
    'dueTime',
    'reminderAt',
    'reminders',
  ],
  habits: [
    'title',
    'description',
    'frequency',
    'category',
    'reminderTime',
    'reminderDays',
    'timeZone',
    'focus',
    'goal',
  ],
  habitCompletions: ['habitId', 'completedDate', 'reason'],
}
export const parents: Partial<Record<Kind, readonly [string, Kind]>> = {
  lists: ['workspaceId', 'workspace'],
  todos: ['listId', 'lists'],
  subTasks: ['todoId', 'todos'],
  habitCompletions: ['habitId', 'habits'],
} as const

export async function find(
  ctx: QueryCtx,
  kind: Kind,
  owner: string,
  id: string,
): Promise<Doc<Kind> | null> {
  if (kind === 'habitCompletions' && id.startsWith('completion:')) {
    const date = id.slice(-10)
    const habit = await find(ctx, 'habits', owner, id.slice(11, -11))
    if (!habit) return null
    return ctx.db
      .query('habitCompletions')
      .withIndex('by_habitId_date', (q) =>
        q
          .eq('habitId', habit._id as Doc<'habits'>['_id'])
          .eq('completedDate', date),
      )
      .unique()
  }
  const native = ctx.db.normalizeId(kind, id)
  const row = native
    ? await ctx.db.get(native)
    : await ctx.db
        .query(kind)
        .withIndex('sync_client', (q) =>
          q.eq('createdBy', owner).eq('clientId', id),
        )
        .unique()
  return row?.createdBy === owner ? row : null
}
export async function record(
  ctx: QueryCtx,
  kind: Kind,
  row: Doc<Kind>,
): Promise<SyncRecord> {
  const data = row as unknown as Record<string, unknown>
  const value: Record<string, unknown> = {
    id: row.clientId ?? row._id,
    remoteId: row._id,
    kind,
    createdBy: row.createdBy,
    createdAt: row.localCreatedAt ?? row._creationTime,
    updatedAt: row.updatedAt ?? row._creationTime,
    deleted: row.deleted ?? false,
    writeId: row.lastWriteId ?? '',
  }
  for (const field of allowed[kind])
    if (data[field] !== undefined) value[field] = data[field]
  const relation = parents[kind]
  if (relation && data[relation[0]]) {
    const id = ctx.db.normalizeId(relation[1], data[relation[0]] as string)
    const parent = id ? await ctx.db.get(id) : null
    value[relation[0]] = parent?.clientId ?? data[relation[0]]
  }
  for (const field of [
    'description',
    'listId',
    'dueDate',
    'dueTime',
    'recurrence',
    'recurrenceIndex',
    'silence',
    'reminderAt',
    'reminders',
    'reminderTime',
    'reminderDays',
    'reason',
  ]) {
    if (allowed[kind].includes(field) && value[field] === undefined)
      value[field] = null
  }
  // Rows saved before `reminders` existed carry only `reminderAt`.
  if (allowed[kind].includes('reminders'))
    value.reminders = remindersOf(
      value as { reminders?: Array<number> | null; reminderAt?: number | null },
    )
  if (kind === 'habitCompletions')
    value.id = `completion:${value.habitId}:${value.completedDate}`
  return value as SyncRecord
}
/**
 * Parents already read, by ID. Convex bills every read of a row, so a loop
 * over many rows shares one of these to read each list and workspace once.
 * Only for reads: a write would leave it stale.
 */
export type ParentRows = Map<string, Doc<Kind> | null>

/** The row's list, workspace, todo or habit; null when it has none left. */
export async function parentOf(
  ctx: QueryCtx,
  kind: Kind,
  row: Doc<Kind>,
  rows: ParentRows = new Map(),
): Promise<Doc<Kind> | null> {
  const relation = parents[kind]
  const parentId =
    relation &&
    ((row as unknown as Record<string, unknown>)[relation[0]] as
      string | undefined)
  if (!parentId) return null
  const known = rows.get(parentId)
  if (known !== undefined) return known
  const parent = await find(ctx, relation[1], row.createdBy, parentId)
  rows.set(parentId, parent)
  return parent
}
export async function deletedAncestor(
  ctx: QueryCtx,
  kind: Kind,
  row: Doc<Kind>,
  rows?: ParentRows,
): Promise<boolean> {
  if (row.deleted) return true
  const relation = parents[kind]
  if (!relation || !(row as unknown as Record<string, unknown>)[relation[0]])
    return false
  const parent = await parentOf(ctx, kind, row, rows)
  return !parent || deletedAncestor(ctx, relation[1], parent, rows)
}
export function validate(
  kind: Kind,
  fields: Record<string, unknown>,
  creating: boolean,
) {
  for (const field of Object.keys(fields)) {
    if (field !== 'deleted' && !allowed[kind].includes(field))
      throw new ConvexError(`Invalid ${kind} field: ${field}`)
  }
  if (
    'title' in fields &&
    (typeof fields.title !== 'string' ||
      !fields.title.trim() ||
      fields.title.length > 1000)
  )
    throw new ConvexError('Enter a title between 1 and 1000 characters')
  if (creating) {
    const required =
      kind === 'habitCompletions' ? ['habitId', 'completedDate'] : ['title']
    if (kind === 'lists') required.push('workspaceId')
    if (kind === 'subTasks') required.push('todoId', 'completed')
    if (kind === 'todos') required.push('status', 'priority')
    if (kind === 'habits') required.push('frequency', 'category')
    for (const field of required)
      if (fields[field] === undefined || fields[field] === null)
        throw new ConvexError(`Missing ${field}`)
  }
  if (fields.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(String(fields.dueDate)))
    throw new ConvexError('Invalid due date')
  if (
    fields.reminderAt != null &&
    (typeof fields.reminderAt !== 'number' ||
      !Number.isFinite(fields.reminderAt))
  )
    throw new ConvexError('Invalid reminder')
  if (
    fields.reminders != null &&
    (!Array.isArray(fields.reminders) ||
      fields.reminders.length > MAX_REMINDERS ||
      !fields.reminders.every(
        (at) => typeof at === 'number' && Number.isFinite(at),
      ))
  )
    throw new ConvexError('Invalid reminders')
  if (fields.reminderTime != null && !isReminderTime(fields.reminderTime))
    throw new ConvexError('Invalid reminder time')
  if (fields.reminderDays != null && !isReminderDays(fields.reminderDays))
    throw new ConvexError('Invalid reminder days')
  if (
    fields.completedDate &&
    !/^\d{4}-\d{2}-\d{2}$/.test(String(fields.completedDate))
  )
    throw new ConvexError('Invalid completion date')
  if (
    fields.reason != null &&
    (typeof fields.reason !== 'string' ||
      fields.reason.length > MAX_REASON_LENGTH)
  )
    throw new ConvexError(
      `Keep the reason under ${MAX_REASON_LENGTH} characters`,
    )
}
export async function receipt(
  ctx: MutationCtx,
  owner: string,
  writeId: string,
) {
  return await ctx.db
    .query('syncReceipts')
    .withIndex('by_owner_write', (q) =>
      q.eq('createdBy', owner).eq('writeId', writeId),
    )
    .unique()
}

/**
 * Tells devices to pull. Every write passes here, so this is also where Notes'
 * calendar hears of it; pass `calendar: false` for a write it doesn't show.
 */
export async function bumpHead(
  ctx: MutationCtx,
  createdBy: string,
  { calendar = true }: { calendar?: boolean } = {},
) {
  if (calendar) await queueCalendarPush(ctx, createdBy)
  const head = await ctx.db
    .query('syncHeads')
    .withIndex('by_owner', (q) => q.eq('createdBy', createdBy))
    .unique()
  if (head) await ctx.db.patch(head._id, { version: head.version + 1 })
  else await ctx.db.insert('syncHeads', { createdBy, version: 1 })
}
