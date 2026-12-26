/// <reference types="vite/client" />
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import mcpTest from '@convex-dev/mcp/test'
import schema from '../schema'
import { internal } from '../_generated/api'
import type { QueryCtx } from '../_generated/server'

vi.mock('../auth', () => ({
  authComponent: {
    registerRoutes: () => {},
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
  createAuth: () => ({}),
}))
const modules = import.meta.glob('/convex/**/*.*s')

beforeAll(() => {
  process.env.CONVEX_SITE_URL = 'https://todo.example.convex.site'
  process.env.SITE_URL = 'https://todo.example'
})

async function setup() {
  const t = convexTest(schema, modules)
  mcpTest.register(t)
  const agent = async (userId: string) => {
    const { apiKey } = await t.action(internal.mcp.createApiKeyForUser, {
      userId,
    })
    return async (name: string, args: Record<string, unknown> = {}) => {
      const res = await t.fetch('/mcp', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'MCP-Protocol-Version': '2025-06-18',
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name, arguments: args },
        }),
      })
      const { result } = (await res.json()) as {
        result: { content: Array<{ text: string }>; isError?: boolean }
      }
      const text = result.content[0]?.text ?? ''
      if (result.isError) throw new Error(text)
      try {
        return JSON.parse(text)
      } catch {
        return text
      }
    }
  }
  return { t, agent }
}

describe('MCP agent', () => {
  it('lints clean', async () => {
    const { mcp } = await import('../mcp')
    expect(mcp.lint()).toEqual([])
  })

  it('runs the focus timer on a subtask, and ends it when ticked off', async () => {
    const { agent } = await setup()
    const call = await agent('owner')
    const [todo] = await call('create_todo', { title: 'Write report' })
    const [part] = await call('add_subtask', {
      todoId: todo.id,
      title: 'Draft the intro',
    })
    await call('set_focus_settings', { focusMinutes: 50 })
    const running = await call('start_focus', { taskId: part.id })
    expect(running).toMatchObject({
      phase: 'focus',
      status: 'running',
      task: { id: part.id, title: 'Draft the intro' },
      settings: { focusMinutes: 50, shortBreakMinutes: 5 },
    })
    expect(running.minutesLeft).toBeGreaterThan(49)
    expect(await call('control_focus', { action: 'pause' })).toMatchObject({
      status: 'paused',
    })
    await call('set_focus_task', { taskId: todo.id })
    expect((await call('focus_timer')).task).toMatchObject({ id: todo.id })
    await call('set_focus_task', { taskId: part.id })

    await call('set_subtask_completed', { subTaskId: part.id, completed: true })
    expect(await call('focus_timer')).toMatchObject({
      status: 'idle',
      task: null,
    })
    await expect(call('start_focus', { taskId: part.id })).rejects.toThrow(
      'already done',
    )
    expect(await call('focus_stats', { period: 'week' })).toMatchObject({
      minutes: 0,
      pomos: 0,
    })
  })

  it('runs the app’s actions: lists, tasks, subtasks and recurrence', async () => {
    const { agent } = await setup()
    const call = await agent('owner')
    const [workspace] = await call('create_workspace', { title: 'Home' })
    const [list] = await call('create_list', {
      workspaceId: workspace.id,
      title: 'Chores',
    })
    const [todo] = await call('create_todo', {
      title: 'Water plants',
      listId: list.id,
      due: '2030-01-06T09:00',
      priority: 'high',
      recurrence: { freq: 'weekly', interval: 1 },
      description: 'The ones on the balcony',
    })
    const [subtask] = await call('add_subtask', {
      todoId: todo.id,
      title: 'Fill the can',
      priority: 'low',
    })
    await call('update_subtask', { subTaskId: subtask.id, priority: 'medium' })

    const overview = await call('overview')
    expect(overview.workspaces).toEqual([
      {
        id: workspace.id,
        title: 'Home',
        lists: [{ id: list.id, title: 'Chores', openTasks: 1 }],
      },
    ])
    const detail = await call('get_todo', { todoId: todo.id })
    expect(detail).toMatchObject({
      title: 'Water plants',
      due: '2030-01-06T09:00',
      priority: 'high',
      description: 'The ones on the balcony',
      list: { id: list.id, title: 'Chores', workspace: 'Home' },
      subtasks: [
        {
          id: subtask.id,
          title: 'Fill the can',
          completed: false,
          priority: 'medium',
        },
      ],
    })

    // Ticking the last subtask completes the task, which prints the next one.
    await call('set_subtask_completed', {
      subTaskId: subtask.id,
      completed: true,
    })
    const open = await call('list_todos', { listId: list.id })
    expect(open.todos).toHaveLength(1)
    expect(open.todos[0]).toMatchObject({
      title: 'Water plants',
      due: '2030-01-13T09:00',
      status: 'pending',
    })
    expect((await call('get_todo', { todoId: todo.id })).status).toBe(
      'completed',
    )

    await call('update_todo', {
      todoId: open.todos[0].id,
      listId: null,
      due: null,
    })
    expect(
      (await call('list_todos', { listId: 'inbox' })).todos[0],
    ).toMatchObject({ due: null, recurrence: null })

    await call('delete_workspace', { workspaceId: workspace.id })
    expect((await call('overview')).workspaces).toEqual([])
  })

  it('logs habits and slips', async () => {
    const { agent } = await setup()
    const call = await agent('owner')
    const [habit] = await call('create_habit', {
      title: 'Late snacks',
      frequency: 'daily',
      category: 'health',
      goal: 'break',
    })
    const { today } = await call('overview')
    await call('log_habit', {
      habitId: habit.id,
      date: today,
      completed: true,
      reason: 'Stayed up',
    })
    const { habits } = await call('list_habits')
    expect(habits).toMatchObject([
      {
        id: habit.id,
        goal: 'break',
        logged: [{ date: today, reason: 'Stayed up' }],
      },
    ])
    await expect(
      call('set_habit_focus', { habitId: habit.id, focus: true }),
    ).rejects.toThrow(/nothing to plan/)
  })

  it('keeps each person to their own records', async () => {
    const { agent } = await setup()
    const owner = await agent('owner')
    const other = await agent('someone-else')
    const [workspace] = await owner('create_workspace', { title: 'Mine' })
    await expect(
      other('rename_workspace', { workspaceId: workspace.id, title: 'Theirs' }),
    ).rejects.toThrow(/no longer exists/)
    expect((await other('overview')).workspaces).toEqual([])
  })
})

describe('MCP task reads', () => {
  async function tasks() {
    // Reading even one unrelated large document exceeds the whole budget.
    const t = convexTest({
      schema,
      modules,
      transactionLimits: { bytesRead: 32_768 },
    })
    const owner = 'owner'
    const ids = await t.run(async ({ db }) => {
      const workspaceId = await db.insert('workspace', {
        createdBy: owner,
        title: 'Home',
      })
      const listId = await db.insert('lists', {
        createdBy: owner,
        workspaceId,
        title: 'Chores',
        clientId: 'my-chores',
      })
      const base = {
        createdBy: owner,
        priority: 'none',
        status: 'pending',
      } as const
      const todoId = await db.insert('todos', {
        ...base,
        title: 'Plants',
        description: 'Water them',
        dueDate: '2030-01-01',
        listId,
      })
      const subTaskId = await db.insert('subTasks', {
        createdBy: owner,
        todoId,
        title: 'Fill can',
        completed: true,
      })
      const description = 'x'.repeat(65_536)
      await db.insert('todos', {
        ...base,
        status: 'completed',
        title: 'Old',
        description,
      })
      const later = await db.insert('todos', {
        ...base,
        status: 'overdue',
        title: 'Garden',
        dueDate: '2030-01-02',
      })
      await db.insert('subTasks', {
        createdBy: owner,
        todoId: later,
        title: 'Later',
        completed: false,
        description,
      })
      return { workspaceId, todoId, subTaskId }
    })
    return { t, owner, ...ids }
  }

  it('reads a task and its own subtasks, checking ownership and deleted parents', async () => {
    const { t, owner, todoId, workspaceId } = await tasks()
    const get = (owner: string) =>
      t.query(internal.agent.queries.todo, { owner, todoId })
    expect(await get(owner)).toMatchObject({
      id: todoId,
      list: { id: 'my-chores' },
      subtasks: [{ title: 'Fill can' }],
    })
    await expect(get('other')).rejects.toThrow('No task')
    await t.run(({ db }) => db.patch(workspaceId, { deleted: true }))
    await expect(get(owner)).rejects.toThrow('No task')
    expect(
      await t.query(internal.agent.queries.todos, {
        owner,
        status: 'open',
        listId: 'my-chores',
        limit: 1,
      }),
    ).toEqual({ total: 0, todos: [] })
  })

  it('uses indexed filters and reads subtasks only for the returned page', async () => {
    const { t, owner, todoId } = await tasks()
    const args = { owner, status: 'open', limit: 1 } as const
    const result = { id: todoId, subtasks: { done: 1, total: 1 } }
    expect(await t.query(internal.agent.queries.todos, args)).toMatchObject({
      total: 2,
      todos: [result],
    })
    for (const filter of [
      { listId: 'my-chores' },
      { from: '2030-01-01', to: '2030-01-01' },
      { to: '2030-01-01' },
    ]) {
      expect(
        await t.query(internal.agent.queries.todos, {
          ...args,
          status: 'all',
          ...filter,
        }),
      ).toMatchObject({ total: 1, todos: [result] })
    }
    expect(
      await t.query(internal.agent.queries.todos, {
        ...args,
        search: ' WATER ',
      }),
    ).toMatchObject({ total: 1, todos: [result] })
  })

  it('keeps completed tasks and subtask details out of overview and habit reads', async () => {
    const { t, owner } = await tasks()
    expect(
      await t.query(internal.agent.queries.overview, { owner }),
    ).toMatchObject({
      inbox: { openTasks: 1 },
      workspaces: [{ lists: [{ id: 'my-chores', openTasks: 1 }] }],
    })
    expect(
      await t.query(internal.agent.queries.habits, { owner, days: 7 }),
    ).toMatchObject({ habits: [] })
  })

  it('edits and moves tasks and edits subtasks without loading unrelated records', async () => {
    const { t, owner, todoId, subTaskId } = await tasks()
    await t.mutation(internal.agent.mutations.updateTodo, {
      owner,
      todoId,
      title: 'Updated',
      listId: null,
      due: null,
    })
    await t.mutation(internal.agent.mutations.updateSubTask, {
      owner,
      subTaskId,
      priority: 'high',
    })
    expect(
      await t.query(internal.agent.queries.todo, { owner, todoId }),
    ).toMatchObject({
      title: 'Updated',
      list: null,
      due: null,
      subtasks: [{ title: 'Fill can', priority: 'high' }],
    })
    await t.mutation(internal.agent.mutations.updateTodo, {
      owner,
      todoId,
      listId: 'my-chores',
    })
    expect(
      await t.query(internal.agent.queries.todo, { owner, todoId }),
    ).toMatchObject({
      list: { id: 'my-chores' },
    })
    await expect(
      t.mutation(internal.agent.mutations.updateTodo, {
        owner: 'other',
        todoId,
        title: 'Not mine',
      }),
    ).rejects.toThrow('No task')
  })

  it('silences a repeating task and resumes it', async () => {
    const { t, agent } = await setup()
    const call = await agent('silencer')
    const [created] = await call('create_todo', {
      title: 'Water plants',
      due: '2099-01-05T09:00',
      recurrence: { freq: 'weekly', interval: 1 },
      reminders: ['2099-01-05T08:00'],
    })
    const todoId = created.id
    await call('silence_todo', {
      todoId,
      length: { kind: 'until', date: '2099-01-14' },
    })
    expect(await call('get_todo', { todoId })).toMatchObject({
      due: '2099-01-19T09:00',
      silenced: { until: '2099-01-14' },
      reminders: ['2099-01-19T08:00'],
    })
    const row = await t.run(async (ctx) => (await ctx.db.query('todos').first())!)
    // A silence is not the owner putting the task off.
    expect(row.dueMoves).toBeUndefined()

    await call('silence_todo', { todoId, length: { kind: 'always' } })
    expect(await call('list_todos', { silenced: true })).toMatchObject({
      total: 1,
      todos: [{ due: null, silenced: { until: null } }],
    })
    expect((await call('list_todos', { silenced: false })).total).toBe(0)

    await call('resume_todo', { todoId })
    expect(await call('get_todo', { todoId })).toMatchObject({
      due: '2099-01-05T09:00',
      silenced: null,
      reminders: ['2099-01-05T08:00'],
    })
    await expect(call('resume_todo', { todoId })).rejects.toThrow()
  })
})
