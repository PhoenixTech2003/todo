/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api } from '../_generated/api'
import type { QueryCtx } from '../_generated/server'
import type { Kind, SyncRecord } from '../sync/model'

vi.mock('../auth', () => ({
  authComponent: {
    getAuthUser: async (ctx: QueryCtx) => {
      const identity = await ctx.auth.getUserIdentity()
      if (!identity) throw new Error('Unauthenticated')
      return { _id: identity.subject }
    },
    safeGetAuthUser: async (ctx: QueryCtx) => {
      const identity = await ctx.auth.getUserIdentity()
      return identity ? { _id: identity.subject } : null
    },
  },
}))
const modules = import.meta.glob('/convex/**/*.*s')
const bytes = (...values: Array<number>) => new Uint8Array(values).buffer
function setup() {
  const t = convexTest(schema, modules)
  const user = t.withIdentity({ subject: 'owner' })
  const write = (kind: Kind, id: string, fields: Partial<SyncRecord>) =>
    user.mutation(api.sync.mutations.write, {
      kind,
      id,
      fields,
      writeId: crypto.randomUUID(),
      createdAt: Date.now(),
    })
  return { t, user, write }
}
describe('description change log', () => {
  it('waits for the todo, orders changes and deduplicates retries', async () => {
    const { t, user, write } = setup()
    const todoId = 'todo-local-id'
    expect(
      await user.query(api.descriptions.queries.head, { todoId }),
    ).toBeNull()
    expect(
      await user.mutation(api.descriptions.mutations.append, {
        todoId,
        changes: [bytes(1)],
      }),
    ).toBeNull()
    await write('todos', todoId, {
      title: 'Task',
      description: 'Old text',
      status: 'pending',
      priority: 'none',
    })
    expect(
      await user.mutation(api.descriptions.mutations.append, {
        todoId,
        changes: [bytes(1), bytes(2)],
      }),
    ).toEqual([1, 2])
    expect(
      await user.mutation(api.descriptions.mutations.append, {
        todoId,
        changes: [bytes(2), bytes(3)],
      }),
    ).toEqual([2, 3])
    expect(await user.query(api.descriptions.queries.head, { todoId })).toBe(3)
    const rows = await user.query(api.descriptions.queries.changes, {
      todoId,
      after: 1,
    })
    expect(rows?.map((row) => row.sequence)).toEqual([2, 3])

    // The seed text is frozen once history exists.
    const saved = await write('todos', todoId, { description: 'Changed' })
    expect(saved.description).toBe('Old text')

    const stranger = t.withIdentity({ subject: 'someone-else' })
    expect(
      await stranger.query(api.descriptions.queries.head, { todoId }),
    ).toBeNull()
  })

  it('starts a recurring todo’s next occurrence with its description', async () => {
    const { user, write } = setup()
    await write('todos', 'series-root', {
      title: 'Weekly',
      status: 'pending',
      priority: 'none',
      dueDate: '2026-10-21',
      recurrence: { freq: 'weekly', interval: 1 },
      recurrenceIndex: 0,
    })
    await user.mutation(api.descriptions.mutations.append, {
      todoId: 'series-root',
      changes: [bytes(7), bytes(8)],
    })
    await write('todos', 'recurrence:series-root:1', {
      title: 'Weekly',
      status: 'pending',
      priority: 'none',
      dueDate: '2026-10-28',
      recurrence: { freq: 'weekly', interval: 1 },
      recurrenceIndex: 1,
      seriesId: 'series-root',
    })
    const rows = await user.query(api.descriptions.queries.changes, {
      todoId: 'recurrence:series-root:1',
      after: 0,
    })
    expect(rows?.map((row) => new Uint8Array(row.data)[0])).toEqual([7, 8])
  })
})
