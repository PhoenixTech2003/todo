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
    safeGetAuthUser: async (ctx: QueryCtx) => {
      const identity = await ctx.auth.getUserIdentity()
      return identity ? { _id: identity.subject } : null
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
    // Overdue todos come after pending ones in the index, but not in the list.
    await write('todos', 'overdue-todo', {
      ...todo,
      title: 'Late',
      dueDate: '2099-03-02',
      status: 'overdue',
    })
    await write('todos', 'deleted-todo', { ...todo, title: 'Gone', dueDate: '2099-03-03' })
    await write('todos', 'deleted-todo', { deleted: true })
    await write('subTasks', 'dated-sub', {
      todoId: 'undated-todo',
      title: 'Part',
      completed: false,
      dueDate: '2099-03-05',
    })

    const todos = await t.query(internal.notes.queries.dueTodosFor, {
      owner: 'owner',
      from: '2099-03-01',
      to: '2099-03-31',
    })
    const place = { workspaceTitle: 'Workspace', listTitle: 'Errands', recurring: false }
    expect(todos).toEqual([
      {
        id: 'overdue-todo',
        title: 'Late',
        dueDate: '2099-03-02',
        dueTime: '',
        priority: 'none',
        ...place,
      },
      {
        id: 'in-range',
        title: 'Buy paint',
        dueDate: '2099-03-04',
        dueTime: '09:30',
        priority: 'none',
        ...place,
      },
      {
        id: 'dated-sub',
        title: 'Part',
        dueDate: '2099-03-05',
        dueTime: '',
        priority: 'none',
        ...place,
        parentId: 'undated-todo',
        parentTitle: 'Someday',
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

describe('the mirrored Notes calendar', () => {
  const task = (title: string) => ({
    noteId: 'note-one',
    noteTitle: 'Garden',
    entryId: title,
    title,
    dueDate: '2099-03-04',
    dueTime: '',
  })

  it('keeps the newest snapshot, even when an older one arrives late', async () => {
    const { t } = await setup()
    const store = (title: string, takenAt: number) =>
      t.mutation(internal.notes.calendar.storeNoteCalendar, {
        owner: 'owner',
        tasks: [task(title)],
        takenAt,
      })
    await store('newer', 2)
    await store('older', 1)
    const snapshot = await t
      .withIdentity({ subject: 'owner' })
      .query(api.notes.calendar.noteCalendar, {})
    expect(snapshot).toEqual({
      tasks: [{ ...task('newer'), listId: '', priority: 'none' }],
      syncedAt: 2,
    })
  })

  it('queues one push to Notes for writes in a row, only when connected', async () => {
    const { t, write } = await setup()
    const link = () =>
      t.run((ctx) =>
        ctx.db
          .query('notesLinks')
          .withIndex('by_createdBy', (q) => q.eq('createdBy', 'owner'))
          .unique(),
      )
    expect(await link()).toBeNull()

    await t.run((ctx) =>
      ctx.db.insert('notesLinks', {
        createdBy: 'owner',
        state: 'state',
        connectedAt: 1,
      }),
    )
    await write('todos', 'first-todo', {
      title: 'One',
      status: 'pending',
      priority: 'none',
      dueDate: '2099-03-04',
    })
    const queued = (await link())?.calendarPushId
    expect(queued).toBeDefined()
    await write('todos', 'second-todo', {
      title: 'Two',
      status: 'pending',
      priority: 'none',
      dueDate: '2099-03-04',
    })
    expect((await link())?.calendarPushId).toBe(queued)
  })

  it('sends a snapshot only for writes the calendar shows', async () => {
    const { t, write } = await setup()
    await t.run((ctx) =>
      ctx.db.insert('notesLinks', {
        createdBy: 'owner',
        state: 'state',
        connectedAt: 1,
      }),
    )
    /** Whether `run` queued a push, starting from none queued. */
    const pushes = async (run: () => Promise<unknown>) => {
      const link = () =>
        t.run((ctx) => ctx.db.query('notesLinks').withIndex('by_createdBy').unique())
      const id = (await link())!._id
      await t.run((ctx) => ctx.db.patch(id, { calendarPushId: undefined }))
      await run()
      return !!(await link())?.calendarPushId
    }
    const todo = { status: 'pending', priority: 'none', listId: 'list-one' } as const
    const dueDate = '2099-03-04'

    // Never on the calendar.
    expect(
      await pushes(() =>
        write('habits', 'habit-one', { title: 'Run', frequency: 'daily', category: 'fitness' }),
      ),
    ).toBe(false)
    expect(
      await pushes(() =>
        write('habitCompletions', 'completion:habit-one:2026-01-01', {
          habitId: 'habit-one',
          completedDate: '2026-01-01',
        }),
      ),
    ).toBe(false)
    expect(await pushes(() => write('todos', 'undated-todo', { ...todo, title: 'Someday' }))).toBe(false)
    expect(await pushes(() => write('todos', 'undated-todo', { title: 'One day' }))).toBe(false)

    // A dated todo, through its life.
    expect(await pushes(() => write('todos', 'dated-todo', { ...todo, title: 'Paint', dueDate }))).toBe(true)
    expect(await pushes(() => write('todos', 'dated-todo', { title: 'Paint' }))).toBe(false)
    expect(await pushes(() => write('todos', 'dated-todo', { status: 'overdue' }))).toBe(false)
    expect(await pushes(() => write('todos', 'dated-todo', { title: 'Paint it' }))).toBe(true)
    expect(await pushes(() => write('todos', 'dated-todo', { status: 'completed' }))).toBe(true)
    expect(await pushes(() => write('todos', 'dated-todo', { title: 'Painted' }))).toBe(false)
    expect(await pushes(() => write('todos', 'dated-todo', { status: 'pending' }))).toBe(true)
    expect(await pushes(() => write('todos', 'dated-todo', { dueDate: null }))).toBe(true)

    // An undated todo names and places its dated subtask.
    expect(
      await pushes(() =>
        write('subTasks', 'sub-undated', { todoId: 'undated-todo', title: 'A', completed: false }),
      ),
    ).toBe(false)
    expect(
      await pushes(() =>
        write('subTasks', 'sub-dated', { todoId: 'undated-todo', title: 'B', completed: false, dueDate }),
      ),
    ).toBe(true)
    expect(await pushes(() => write('todos', 'undated-todo', { title: 'Renamed' }))).toBe(true)
    expect(await pushes(() => write('subTasks', 'sub-dated', { completed: true }))).toBe(true)
    expect(await pushes(() => write('todos', 'undated-todo', { title: 'Again' }))).toBe(false)

    // Places are shown by name.
    expect(await pushes(() => write('lists', 'list-one', { title: 'Chores' }))).toBe(true)
    expect(await pushes(() => write('workspace', 'workspace-two', { title: 'New' }))).toBe(false)
    expect(await pushes(() => write('todos', 'undated-todo', { deleted: true }))).toBe(false)
  })
})
