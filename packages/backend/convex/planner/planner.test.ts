/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api, internal } from '../_generated/api'
import type { QueryCtx } from '../_generated/server'
import type { Kind, SyncRecord } from '../sync/model'
import type { TaskEntry } from '../notes/model'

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

async function seedList(write: ReturnType<typeof setup>['write']) {
  await write('workspace', 'workspace-1', { title: 'Work' })
  await write('lists', 'list-0001', { title: 'Ideas', workspaceId: 'workspace-1' })
}

const entry = (entryId: string, fields: Partial<TaskEntry> = {}): TaskEntry => ({
  entryId,
  title: entryId,
  description: '',
  dueDate: '',
  dueTime: '',
  reminders: [],
  priority: 'none',
  subtasks: [],
  ...fields,
})

describe('transfer from Notes', () => {
  it('creates the todo and subtasks once, however often it is retried', async () => {
    const { t, write } = setup()
    await seedList(write)
    const args = {
      owner: 'owner',
      noteId: 'note-1',
      listId: 'list-0001',
      timeZone: 'Africa/Blantyre',
      tasks: [
        entry('t1', {
          priority: 'high',
          subtasks: [
            {
              entryId: 's1',
              title: 's1',
              description: '',
              dueDate: '',
              dueTime: '',
              reminders: [],
              completed: false,
            },
          ],
        }),
      ],
    }
    const first = await t.mutation(internal.notes.mutations.transfer, args)
    const again = await t.mutation(internal.notes.mutations.transfer, args)
    expect(again).toEqual(first)
    expect(first[0]).toMatchObject({
      entryId: 't1',
      todoId: 'notes:t1',
      subtasks: [{ entryId: 's1', subTaskId: 'notes:s1' }],
    })
    const todos = await t.run((ctx) => ctx.db.query('todos').collect())
    expect(todos).toHaveLength(1)
    expect(todos[0]).toMatchObject({ title: 't1', priority: 'high', status: 'pending' })
  })
})

describe('3-3-3 drafts', () => {
  it('fills the blocks by priority and due date and accepts into todos', async () => {
    const { t, user, write } = setup()
    await seedList(write)
    await write('todos', 'todo-high', {
      title: 'Ship the release',
      priority: 'high',
      status: 'pending',
      listId: 'list-0001',
    })
    await write('todos', 'todo-medium', {
      title: 'Review the budget',
      priority: 'medium',
      status: 'pending',
      dueDate: '2026-10-20',
      listId: 'list-0001',
    })
    await write('habits', 'habit-walk', {
      title: 'Walk',
      frequency: 'daily',
      category: 'health',
      focus: true,
    })
    await t.mutation(internal.planner.mutations.saveDraft, {
      owner: 'owner',
      date: '2026-10-17',
      notify: false,
      notes: [
        {
          noteId: 'note-1',
          noteTitle: 'Ideas',
          createdAt: 1,
          link: {
            workspaceId: 'workspace-1',
            workspaceTitle: 'Work',
            listId: 'list-0001',
            listTitle: 'Ideas',
          },
          tasks: [entry('t1', { title: 'Call the bank', priority: 'medium' })],
        },
      ],
    })
    const overview = await user.query(api.planner.queries.overview, {
      today: '2026-10-16',
      tomorrow: '2026-10-17',
    })
    const plan = overview!.tomorrow!
    expect(
      await user.query(api.planner.queries.statuses, {
        today: '2026-10-16',
        tomorrow: '2026-10-17',
      }),
    ).toEqual({ today: null, tomorrow: 'draft' })
    expect(plan.deep).toEqual(['todo:todo-high'])
    // The dated medium task outranks the undated one from the note.
    expect(plan.important).toEqual(['todo:todo-medium', 'note:note-1:t1'])
    expect(plan.rest).toEqual(['habit-walk'])
    // Each task says where it is filed, from To-do or from the note's list.
    const location = (key: string) =>
      plan.candidates.find((c) => c.key === key)?.location
    expect(location('todo:todo-high')).toBe('Work › Ideas')
    expect(location('note:note-1:t1')).toBe('Work › Ideas')

    await expect(
      user.mutation(api.planner.mutations.updateSlots, {
        planId: plan._id,
        deep: ['todo:todo-high'],
        important: ['todo:todo-high'],
        rest: [],
      }),
    ).rejects.toThrow()

    await t.mutation(internal.planner.mutations.commitAccept, {
      owner: 'owner',
      planId: plan._id,
      timeZone: 'Africa/Blantyre',
      notes: [
        {
          noteId: 'note-1',
          listId: 'list-0001',
          chosen: false,
          tasks: [entry('t1', { title: 'Call the bank', priority: 'medium' })],
        },
      ],
    })
    const accepted = (await user.query(api.planner.queries.overview, {
      today: '2026-10-17',
      tomorrow: '2026-10-18',
    }))!.today!
    expect(accepted.important).toEqual(['todo:todo-medium', 'todo:notes:t1'])
    const todos = await t.run((ctx) => ctx.db.query('todos').collect())
    // Picked tasks without a date fall due on the planned day.
    expect(todos.find((r) => r.clientId === 'todo-high')?.dueDate).toBe('2026-10-17')
    expect(todos.find((r) => r.clientId === 'notes:t1')?.dueDate).toBe('2026-10-17')
    expect(todos.find((r) => r.clientId === 'todo-medium')?.dueDate).toBe('2026-10-20')
  })

  it('lets an accepted plan swap tasks, and dates the new ones', async () => {
    const { t, user, write } = setup()
    await seedList(write)
    for (const id of ['todo-aaa', 'todo-bbb', 'todo-ccc', 'todo-ddd', 'todo-eee'])
      await write('todos', id, {
        title: id,
        priority: id === 'todo-aaa' ? 'high' : 'medium',
        status: 'pending',
        listId: 'list-0001',
      })
    await t.mutation(internal.planner.mutations.saveDraft, {
      owner: 'owner',
      date: '2026-10-17',
      notify: false,
      notes: [],
    })
    const overview = () =>
      user.query(api.planner.queries.overview, {
        today: '2026-10-17',
        tomorrow: '2026-10-18',
      })
    const draft = (await overview())!.today!
    await t.mutation(internal.planner.mutations.commitAccept, {
      owner: 'owner',
      planId: draft._id,
      timeZone: 'Africa/Blantyre',
      notes: [],
    })
    const plan = (await overview())!.today!
    const spare = plan.candidates.find(
      (c) => ![...plan.deep, ...plan.important].includes(c.key),
    )!.key
    const important = [spare, ...plan.important.slice(1)]
    await user.mutation(api.planner.mutations.updateSlots, {
      planId: plan._id,
      deep: plan.deep,
      important,
      rest: plan.rest,
    })
    expect((await overview())!.today).toMatchObject({ status: 'accepted', important })
    const todos = await t.run((ctx) => ctx.db.query('todos').collect())
    expect(todos.find((r) => `todo:${r.clientId}` === spare)?.dueDate).toBe('2026-10-17')
  })

  it('offers todos made after accepting for an open slot', async () => {
    const { t, user, write } = setup()
    await seedList(write)
    await write('todos', 'todo-aaa', {
      title: 'todo-aaa',
      priority: 'medium',
      status: 'pending',
      listId: 'list-0001',
    })
    await t.mutation(internal.planner.mutations.saveDraft, {
      owner: 'owner',
      date: '2026-10-17',
      notify: false,
      notes: [],
    })
    const overview = () =>
      user.query(api.planner.queries.overview, {
        today: '2026-10-17',
        tomorrow: '2026-10-18',
      })
    await t.mutation(internal.planner.mutations.commitAccept, {
      owner: 'owner',
      planId: (await overview())!.today!._id,
      timeZone: 'Africa/Blantyre',
      notes: [],
    })
    await write('todos', 'todo-new', {
      title: 'Added later',
      priority: 'low',
      status: 'pending',
      listId: 'list-0001',
    })
    const plan = (await overview())!.today!
    expect(plan.candidates.map((c) => c.key)).toContain('todo:todo-new')
    const important = [...plan.important, 'todo:todo-new']
    await user.mutation(api.planner.mutations.updateSlots, {
      planId: plan._id,
      deep: plan.deep,
      important,
      rest: plan.rest,
    })
    expect((await overview())!.today).toMatchObject({ important })
    const todo = await t.run((ctx) =>
      ctx.db
        .query('todos')
        .filter((q) => q.eq(q.field('clientId'), 'todo-new'))
        .unique(),
    )
    expect(todo?.dueDate).toBe('2026-10-17')
  })

  it('shows a planned task and habit as they are edited', async () => {
    const { t, user, write } = setup()
    await seedList(write)
    for (const id of ['todo-aaa', 'todo-bbb'])
      await write('todos', id, {
        title: id,
        priority: 'medium',
        status: 'pending',
        listId: 'list-0001',
      })
    await write('habits', 'habit-one', {
      title: 'Walk',
      frequency: 'daily',
      category: 'health',
    })
    await t.mutation(internal.planner.mutations.saveDraft, {
      owner: 'owner',
      date: '2026-10-17',
      notify: false,
      notes: [],
    })
    await write('todos', 'todo-aaa', { title: 'Renamed', priority: 'high' })
    await write('todos', 'todo-bbb', { title: 'Finished', status: 'completed' })
    await write('habits', 'habit-one', { title: 'Run' })
    const plan = (await user.query(api.planner.queries.overview, {
      today: '2026-10-17',
      tomorrow: '2026-10-18',
    }))!.today!
    const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
    expect(byKey.get('todo:todo-aaa')).toMatchObject({
      title: 'Renamed',
      priority: 'high',
    })
    expect(byKey.get('todo:todo-bbb')?.title).toBe('Finished')
    expect(plan.habits.find((h) => h.id === 'habit-one')?.title).toBe('Run')
  })

  it('drops a deleted todo from the plan and its choices', async () => {
    const { t, user, write } = setup()
    await seedList(write)
    for (const id of ['todo-aaa', 'todo-bbb'])
      await write('todos', id, {
        title: id,
        priority: 'medium',
        status: 'pending',
        listId: 'list-0001',
      })
    await t.mutation(internal.planner.mutations.saveDraft, {
      owner: 'owner',
      date: '2026-10-17',
      notify: false,
      notes: [],
    })
    const overview = () =>
      user.query(api.planner.queries.overview, {
        today: '2026-10-17',
        tomorrow: '2026-10-18',
      })
    expect((await overview())!.today!.important).toContain('todo:todo-aaa')
    await write('todos', 'todo-aaa', { deleted: true })
    await write('todos', 'todo-bbb', { deleted: true })
    const plan = (await overview())!.today!
    expect(plan.important).toEqual([])
    expect(plan.candidates).toEqual([])
  })

  it('lets an accepted plan take a task from Notes into To-do', async () => {
    const { t, user, write } = setup()
    await seedList(write)
    await write('todos', 'todo-aaa', {
      title: 'Ship the release',
      priority: 'high',
      status: 'pending',
      listId: 'list-0001',
    })
    const task = entry('t1', { title: 'Call the bank', priority: 'low' })
    const otherTask = entry('t2', { title: 'Book a flight', priority: 'low' })
    await t.mutation(internal.planner.mutations.saveDraft, {
      owner: 'owner',
      date: '2026-10-17',
      notify: false,
      notes: [{ noteId: 'note-1', noteTitle: 'Ideas', createdAt: 1, tasks: [task, otherTask] }],
    })
    const overview = () =>
      user.query(api.planner.queries.overview, {
        today: '2026-10-17',
        tomorrow: '2026-10-18',
      })
    const draft = (await overview())!.today!
    await t.mutation(internal.planner.mutations.commitAccept, {
      owner: 'owner',
      planId: draft._id,
      timeZone: 'Africa/Blantyre',
      notes: [],
    })
    // An accepted plan's own slot update still takes To-do's tasks only.
    await expect(
      user.mutation(api.planner.mutations.updateSlots, {
        planId: draft._id,
        deep: ['todo:todo-aaa'],
        important: ['note:note-1:t1'],
        rest: [],
      }),
    ).rejects.toThrow()
    await t.mutation(internal.planner.mutations.commitAccept, {
      owner: 'owner',
      planId: draft._id,
      timeZone: 'Africa/Blantyre',
      slots: { deep: ['todo:todo-aaa'], important: ['note:note-1:t1'], rest: [] },
      notes: [{ noteId: 'note-1', listId: 'list-0001', chosen: true, tasks: [task] }],
    })
    const plan = (await overview())!.today!
    expect(plan).toMatchObject({ status: 'accepted', important: ['todo:notes:t1'] })
    // The note's other task knows its list now.
    expect(plan.candidates.find((c) => c.key === 'note:note-1:t2')?.note?.listId).toBe(
      'list-0001',
    )
    const todos = await t.run((ctx) => ctx.db.query('todos').collect())
    expect(todos.find((r) => r.clientId === 'notes:t1')?.dueDate).toBe('2026-10-17')

    // A task that has left Notes since can't join.
    await expect(
      t.mutation(internal.planner.mutations.commitAccept, {
        owner: 'owner',
        planId: draft._id,
        timeZone: 'Africa/Blantyre',
        slots: { deep: ['todo:todo-aaa'], important: ['note:note-1:t2'], rest: [] },
        notes: [],
      }),
    ).rejects.toThrow('no longer in Notes')
  })

  it('keeps at most three focus habits', async () => {
    const { t, write } = setup()
    for (const id of ['habit-a1', 'habit-b2', 'habit-c3', 'habit-d4'])
      await write('habits', id, {
        title: id,
        frequency: 'daily',
        category: 'health',
        focus: true,
      })
    const habits = await t.run((ctx) => ctx.db.query('habits').collect())
    expect(habits.filter((h) => h.focus)).toHaveLength(3)
  })

  it('drafts tomorrow straight away when today’s draft time has passed', async () => {
    vi.useFakeTimers()
    // 21:20 in Blantyre (UTC+2), after the 20:00 default.
    vi.setSystemTime(new Date('2026-10-16T19:20:00Z'))
    const { t, user } = setup()
    await user.mutation(api.planner.mutations.ensureSettings, {
      timeZone: 'Africa/Blantyre',
    })
    const settings = await t.run((ctx) => ctx.db.query('planSettings').unique())
    expect(settings?.nextRunAt).toBe(Date.now())

    // With tomorrow already planned, the draft waits for tomorrow evening.
    await t.mutation(internal.planner.mutations.saveDraft, {
      owner: 'owner',
      date: '2026-10-17',
      notes: [],
      notify: false,
    })
    await user.mutation(api.planner.mutations.saveSettings, {
      time: '19:00',
      timeZone: 'Africa/Blantyre',
    })
    const later = await t.run((ctx) => ctx.db.query('planSettings').unique())
    expect(later?.nextRunAt).toBe(new Date('2026-10-17T17:00:00Z').getTime())
    vi.useRealTimers()
  })

  it('drafts a plan for today with the same ranking', async () => {
    const { user, write } = setup()
    await seedList(write)
    await write('todos', 'todo-today', {
      title: 'Fix the login bug',
      priority: 'high',
      status: 'pending',
      listId: 'list-0001',
    })
    await user.action(api.planner.actions.planTomorrow, { date: '2026-10-17' })
    const overview = await user.query(api.planner.queries.overview, {
      today: '2026-10-17',
      tomorrow: '2026-10-18',
    })
    expect(overview?.today).toMatchObject({
      status: 'draft',
      date: '2026-10-17',
      deep: ['todo:todo-today'],
    })
    expect(overview?.tomorrow).toBeNull()
  })
})

