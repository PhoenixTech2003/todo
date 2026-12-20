import { ConvexError } from 'convex/values'
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'
import { changesFor } from '../sync/changes'
import { find, parents, record } from '../sync/model'
import { writeRecord } from '../sync/mutations'
import { isLive, kinds, parentId } from '../sync/replica'
import { timeZoneOf } from '../wrapped/model'
import type { ActionArgs } from '../sync/changes'
import type { Kind, RecordData, Replica } from '../sync/replica'
import type { Doc } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'

/**
 * What MCP agents share: the owner's records as a device holds them, and the
 * same actions the screens run, so a change from an agent is one the app
 * would have made itself (recurrence, subtasks settling, cascading deletes).
 */

/**
 * Every record but habit check-ins, which only `habitId`'s are loaded for:
 * no action reads another habit's.
 */
async function replicaFor(
  ctx: QueryCtx,
  owner: string,
  habitId?: string,
): Promise<Replica> {
  const records: Replica = {}
  const add = (value: RecordData) => (records[value.id] = value)
  for (const kind of kinds) {
    if (kind === 'habitCompletions') continue
    const rows = ctx.db
      .query(kind as 'todos')
      .withIndex('sync_owner', (q) => q.eq('createdBy', owner))
    for await (const row of rows)
      add(await record(ctx, kind, row as Doc<typeof kind>))
  }
  const habit = habitId ? await find(ctx, 'habits', owner, habitId) : null
  if (habit) {
    const rows = ctx.db
      .query('habitCompletions')
      .withIndex('by_habitId', (q) =>
        q.eq('habitId', habit._id as Doc<'habits'>['_id']),
      )
    for await (const row of rows)
      add(await record(ctx, 'habitCompletions', row))
  }
  return records
}

// Editing fields or moving a task only needs the item and its ancestors.
// Completion, recurrence and deletion still need siblings or descendants.
export async function taskEdit(
  ctx: MutationCtx,
  owner: string,
  kind: 'todos' | 'subTasks',
  id: string,
  listId?: string | null,
) {
  const records: Replica = Object.create(null)
  async function load(kind: Kind, id: string): Promise<void> {
    if (records[id]) return
    const row = await find(ctx, kind, owner, id)
    if (!row) return
    const item = await record(ctx, kind, row)
    records[item.id] = item
    const parent = parentId(item)
    const relation = parents[kind]
    if (parent && relation) await load(relation[1], parent)
  }
  await load(kind, id)
  if (listId) await load('lists', listId)
  const item = records[id]
  if (!item || item.kind !== kind || !isLive(records, item))
    throw new ConvexError(
      kind === 'todos' ? 'No task with that ID' : 'No subtask with that ID',
    )

  type Edit =
    | 'updateTodo'
    | 'setTodoReminders'
    | 'moveTodoToList'
    | 'updateSubTask'
    | 'setSubTaskReminders'
  return {
    item,
    apply: <T extends Edit>(action: T, input: ActionArgs[T]) =>
      applyAction(ctx, owner, records, action, input),
  }
}

/**
 * Runs one of the app's actions for `owner` in their time zone and saves
 * each change as a sync write. Returns what changed, created records first.
 */
export async function act<T extends keyof ActionArgs>(
  ctx: MutationCtx,
  owner: string,
  action: T,
  input: ActionArgs[T],
) {
  const { habitId } = input as { habitId?: string }
  const records = await replicaFor(ctx, owner, habitId)
  return applyAction(ctx, owner, records, action, input)
}

async function applyAction<T extends keyof ActionArgs>(
  ctx: MutationCtx,
  owner: string,
  records: Replica,
  action: T,
  input: ActionArgs[T],
) {
  const zone = await timeZoneOf(ctx, owner)
  let changes
  try {
    changes = changesFor(records, action, input, crypto.randomUUID(), zone)
  } catch (error) {
    throw new ConvexError(
      error instanceof Error ? error.message : String(error),
    )
  }
  const now = Date.now()
  for (const change of changes)
    await writeRecord(ctx, owner, {
      id: change.id,
      kind: change.kind,
      writeId: `mcp:${crypto.randomUUID()}`,
      createdAt: now,
      fields: change.fields,
    })
  const changed = new Map(changes.map((change) => [change.id, change]))
  return [...changed.values()].map((change) => ({
    kind: change.kind,
    id: change.id,
    created: !records[change.id],
  }))
}

/** `yyyy-MM-ddTHH:mm` on the owner's clock, to epoch ms. */
export function instantsOf(times: Array<string>, timeZone: string) {
  return times.map((time) => {
    const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time)
      ? fromZonedTime(time, timeZone).getTime()
      : NaN
    if (!Number.isFinite(at))
      throw new ConvexError(`Send times as YYYY-MM-DDTHH:mm, not "${time}"`)
    return at
  })
}

export const clockOf = (at: number, timeZone: string) =>
  formatInTimeZone(at, timeZone, "yyyy-MM-dd'T'HH:mm")

/** A due date and optional time as `changesFor` takes them. */
export function dueOf(due: string | null | undefined) {
  if (!due) return undefined
  if (!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(due))
    throw new ConvexError(
      `Send the due date as YYYY-MM-DD or YYYY-MM-DDTHH:mm, not "${due}"`,
    )
  return due
}

export const dueText = (row: Pick<RecordData, 'dueDate' | 'dueTime'>) =>
  row.dueDate
    ? row.dueTime
      ? `${row.dueDate}T${row.dueTime}`
      : row.dueDate
    : null
