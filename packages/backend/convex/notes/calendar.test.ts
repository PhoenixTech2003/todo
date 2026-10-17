/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api, internal } from '../_generated/api'
import type { QueryCtx } from '../_generated/server'
import type { Kind, SyncRecord } from '../sync/model'

vi.mock('../auth', () => ({
  authComponent: {
    getAuthUser: async (ctx: QueryCtx) => {
      const identity = await ctx.auth.getUserIdentity()
      if (!identity) throw new Error('Unauthenticated')
      return { _id: identity.subject }
    },
  },
}))
const modules = import.meta.glob('/convex/**/*.*s')

async function setup() {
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
  await write('workspace', 'workspace-one', { title: 'Workspace' })
  await write('lists', 'list-one', {
    title: 'Errands',
    workspaceId: 'workspace-one',
  })
  return { t, write }
}

describe("Notes' due-date calendar", () => {
  it('lists open todos due in the range with their list', async () => {
    const { t, write } = await setup()
    const todo = {
      listId: 'list-one',
      status: 'pending',
      priority: 'none',
    } as const
    await write('todos', 'in-range', {
      ...todo,
      title: 'Buy paint',
      dueDate: '2099-03-04',
      dueTime: '09:30',
    })
    await write('todos', 'done-todo', {
      ...todo,
      title: 'Done',
      dueDate: '2099-03-05',
      status: 'completed',
    })
    await write('todos', 'later-todo', {
      ...todo,
      title: 'Later',
      dueDate: '2099-05-01',
    })
    await write('todos', 'undated-todo', { ...todo, title: 'Someday' })

    const todos = await t.query(internal.notes.queries.dueTodosFor, {
      owner: 'owner',
      from: '2099-03-01',
      to: '2099-03-31',
    })
    expect(todos).toEqual([
      {
        id: 'in-range',
        title: 'Buy paint',
        dueDate: '2099-03-04',
        dueTime: '09:30',
        priority: 'none',
        workspaceTitle: 'Workspace',
        listTitle: 'Errands',
        recurring: false,
      },
    ])
  })

  it('moves a todo and its reminders, and takes it off the calendar', async () => {
    const { t, write } = await setup()
    const reminder = Date.UTC(2099, 2, 4, 8, 30)
    await write('todos', 'paint-todo', {
      title: 'Buy paint',
      listId: 'list-one',
      status: 'pending',
      priority: 'none',
      dueDate: '2099-03-04',
      dueTime: '09:30',
      timeZone: 'UTC',
      reminders: [reminder],
    })
    const read = () =>
      t.run(async (ctx) =>
        ctx.db
          .query('todos')
          .withIndex('sync_client', (q) =>
            q.eq('createdBy', 'owner').eq('clientId', 'paint-todo'),
          )
          .unique(),
      )

    await t.mutation(internal.notes.mutations.reschedule, {
      owner: 'owner',
      todoId: 'paint-todo',
      dueDate: '2099-03-06',
      dueTime: '09:30',
    })
    let saved = await read()
    expect(saved).toMatchObject({
      dueDate: '2099-03-06',
      dueTime: '09:30',
      status: 'pending',
    })
    expect(saved?.reminders).toEqual([reminder + 2 * 86_400_000])

    await t.mutation(internal.notes.mutations.reschedule, {
      owner: 'owner',
      todoId: 'paint-todo',
      dueDate: '',
      dueTime: '',
    })
    saved = await read()
    expect(saved?.dueDate).toBeUndefined()
    expect(saved?.dueTime).toBeUndefined()

    await expect(
      t.mutation(internal.notes.mutations.reschedule, {
        owner: 'someone-else',
        todoId: 'paint-todo',
        dueDate: '2099-03-06',
        dueTime: '',
      }),
    ).rejects.toThrow()
  })
})
