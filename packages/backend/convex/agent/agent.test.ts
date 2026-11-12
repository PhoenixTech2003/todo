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
