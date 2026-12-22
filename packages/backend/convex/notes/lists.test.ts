/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api, internal } from '../_generated/api'
import { noteListTasks } from './actions'
import { isFromNotes } from './ids'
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

const task = (entryId: string, listId = 'list-one') => ({
  noteId: 'note-1',
  noteTitle: 'Garden',
  listId,
  entryId,
  title: `Task ${entryId}`,
  dueDate: '',
  dueTime: '',
  priority: 'none' as const,
  completed: false,
  subtasks: 0,
})
const entry = (entryId: string) => ({
  entryId,
  title: `Task ${entryId}`,
  description: '',
  dueDate: '',
  dueTime: '',
  reminders: [],
  priority: 'none' as const,
  subtasks: [],
})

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
  await write('lists', 'list-one', { title: 'Errands', workspaceId: 'workspace-one' })
  return { t, user }
}

describe("a list's tasks from Notes", () => {
  it('waits for a snapshot with list tasks', async () => {
    const { t, user } = await setup()
    expect(await user.query(api.notes.lists.noteListTasks, { listId: 'list-one' })).toBeNull()
    await t.mutation(internal.notes.calendar.storeNoteCalendar, {
      owner: 'owner',
      tasks: [],
      takenAt: 1,
    })
    expect(await user.query(api.notes.lists.noteListTasks, { listId: 'list-one' })).toBeNull()
  })

  it("shows the list's own tasks until they are transferred, then marks the todo", async () => {
    const { t, user } = await setup()
    await t.mutation(internal.notes.calendar.storeNoteCalendar, {
      owner: 'owner',
      tasks: [],
      listTasks: [task('t1'), task('t2'), task('t3', 'list-two')],
      takenAt: 1,
    })
    const ids = async () =>
      (await user.query(api.notes.lists.noteListTasks, { listId: 'list-one' }))?.tasks.map(
        (t) => t.entryId,
      )
    expect(await ids()).toEqual(['t1', 't2'])
    expect(await user.query(api.notes.lists.fromNotes, {})).toEqual([])

    const [item] = await t.mutation(internal.notes.mutations.transfer, {
      owner: 'owner',
      noteId: 'note-1',
      listId: 'list-one',
      timeZone: 'UTC',
      tasks: [entry('t1')],
    })
    // Gone from the Notes section before Notes' next snapshot says so.
    expect(await ids()).toEqual(['t2'])
    expect(await user.query(api.notes.lists.fromNotes, {})).toEqual([item.todoId])
    // Apps tell by the ID alone, and by the series for later occurrences.
    expect(isFromNotes({ _id: item.todoId })).toBe(true)
    expect(isFromNotes({ _id: 'recurrence:x:1', seriesId: item.todoId })).toBe(true)
    expect(isFromNotes({ _id: 'todo-one' })).toBe(false)
  })

  it('shows tasks from notes with no list in the inbox and files them there', async () => {
    const { t, user } = await setup()
    await t.mutation(internal.notes.calendar.storeNoteCalendar, {
      owner: 'owner',
      tasks: [],
      listTasks: [task('t1', ''), task('t2')],
      takenAt: 1,
    })
    const inbox = async () =>
      (await user.query(api.notes.lists.noteListTasks, { listId: '' }))?.tasks.map(
        (t) => t.entryId,
      )
    expect(await inbox()).toEqual(['t1'])
    // Left out, the list ID takes every task not yet transferred.
    const all = await user.query(api.notes.lists.noteListTasks, {})
    expect(all?.tasks.map((t) => t.entryId)).toEqual(['t1', 't2'])
    await t.mutation(internal.notes.mutations.transfer, {
      owner: 'owner',
      noteId: 'note-1',
      listId: '',
      timeZone: 'UTC',
      tasks: [entry('t1')],
    })
    expect(await inbox()).toEqual([])
    const [todo] = await t.run((ctx) => ctx.db.query('todos').collect())
    expect(todo.title).toBe('Task t1')
    expect(todo.listId).toBeUndefined()
  })

  it("gives calendar tasks their note's list and drops them once transferred", async () => {
    const { t, user } = await setup()
    const due = (entryId: string) => ({
      noteId: 'note-1',
      noteTitle: 'Garden',
      entryId,
      title: `Task ${entryId}`,
      dueDate: '2099-03-04',
      dueTime: '',
    })
    await t.mutation(internal.notes.calendar.storeNoteCalendar, {
      owner: 'owner',
      tasks: [due('t1'), due('t2')],
      listTasks: [task('t1')],
      takenAt: 1,
    })
    const calendar = async () =>
      (await user.query(api.notes.calendar.noteCalendar, {}))?.tasks.map((t) => [
        t.entryId,
        t.listId,
      ])
    expect(await calendar()).toEqual([
      ['t1', 'list-one'],
      ['t2', ''],
    ])
    await t.mutation(internal.notes.mutations.transfer, {
      owner: 'owner',
      noteId: 'note-1',
      listId: 'list-one',
      timeZone: 'UTC',
      tasks: [entry('t1')],
    })
    expect(await calendar()).toEqual([['t2', '']])
  })

  it('fills what an older Notes leaves out', () => {
    expect(noteListTasks([{ entryId: 'a', listId: 'l', priority: 'urgent' }])).toEqual([
      { ...task('a', 'l'), noteId: '', noteTitle: '', title: '' },
    ])
  })
})
