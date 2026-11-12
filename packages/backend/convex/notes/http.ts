import { ConvexError } from 'convex/values'
import { httpAction } from '../_generated/server'
import { internal } from '../_generated/api'
import { secret, sha256 } from './model'
import { noteCalendarTasks, noteListTasks } from './actions'
import type { ActionCtx } from '../_generated/server'

/**
 * The endpoints Notes calls. Each request carries the token Notes received
 * when the user connected the two apps, except the exchange that issues it.
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const fail = (message: string, status = 400) => json({ error: message }, status)

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

async function ownerOf(ctx: ActionCtx, request: Request) {
  const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1]
  if (!token) return null
  return ctx.runQuery(internal.notes.queries.ownerForToken, {
    tokenHash: await sha256(token),
  })
}

/** Notes trades the one-time code for its token and hands over its own. */
export const exchange = httpAction(async (ctx, request) => {
  const body = await readBody(request)
  const { code, state, notesToken } = body ?? {}
  if (
    typeof code !== 'string' ||
    typeof state !== 'string' ||
    typeof notesToken !== 'string' ||
    notesToken.length < 32
  )
    return fail('Send a code, its state and a Notes token')
  const token = secret()
  const ok = await ctx.runMutation(internal.notes.mutations.redeemCode, {
    codeHash: await sha256(code),
    state,
    tokenHash: await sha256(token),
    notesToken,
  })
  return ok ? json({ token }) : fail('This code has expired or was already used', 401)
})

export const lists = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (!owner) return fail('Not connected', 401)
  return json({
    workspaces: await ctx.runQuery(internal.notes.queries.listsFor, { owner }),
  })
})

export const transfer = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (!owner) return fail('Not connected', 401)
  const body = await readBody(request)
  if (!body) return fail('Send the note and its tasks')
  try {
    const transferred = await ctx.runMutation(internal.notes.mutations.transfer, {
      owner,
      noteId: body.noteId as string,
      listId: body.listId as string,
      timeZone: body.timeZone as string,
      tasks: body.tasks as never,
    })
    return json({ transferred })
  } catch (error) {
    // Argument validation rejects malformed tasks before anything is written.
    return fail(error instanceof Error ? error.message : 'Unable to transfer these tasks')
  }
})

/** Open todos due from one day to another, for Notes' due-date calendar. */
export const calendar = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (!owner) return fail('Not connected', 401)
  const body = await readBody(request)
  if (typeof body?.from !== 'string' || typeof body.to !== 'string')
    return fail('Send the first and last day to look at')
  return json({
    todos: await ctx.runQuery(internal.notes.queries.dueTodosFor, {
      owner,
      from: body.from,
      to: body.to,
    }),
  })
})

export const reschedule = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (!owner) return fail('Not connected', 401)
  const body = await readBody(request)
  if (
    typeof body?.todoId !== 'string' ||
    typeof body.dueDate !== 'string' ||
    typeof body.dueTime !== 'string'
  )
    return fail('Send a todo ID, its new day and its time')
  try {
    await ctx.runMutation(internal.notes.mutations.reschedule, {
      owner,
      todoId: body.todoId,
      dueDate: body.dueDate,
      dueTime: body.dueTime,
    })
  } catch (error) {
    return fail(error instanceof ConvexError ? String(error.data) : 'Unable to move this todo')
  }
  return json({ ok: true })
})

/** Ticks a todo or subtask off from Notes' calendar, or reopens it. */
export const complete = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (!owner) return fail('Not connected', 401)
  const body = await readBody(request)
  if (typeof body?.id !== 'string' || typeof body.completed !== 'boolean')
    return fail('Send a todo or subtask ID and whether it is done')
  try {
    await ctx.runMutation(internal.notes.mutations.complete, {
      owner,
      id: body.id,
      completed: body.completed,
    })
  } catch (error) {
    return fail(error instanceof ConvexError ? String(error.data) : 'Unable to update this task')
  }
  return json({ ok: true })
})

/** Notes' snapshot of its open brainstorming tasks and its lists' tasks, sent after each change. */
export const calendarMirror = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (!owner) return fail('Not connected', 401)
  const body = await readBody(request)
  if (!Array.isArray(body?.tasks) || typeof body.takenAt !== 'number')
    return fail('Send the tasks and when they were read')
  await ctx.runMutation(internal.notes.calendar.storeNoteCalendar, {
    owner,
    tasks: noteCalendarTasks(body.tasks as Array<Record<string, string>>),
    ...(Array.isArray(body.listTasks)
      ? { listTasks: noteListTasks(body.listTasks as Array<Record<string, unknown>>) }
      : {}),
    takenAt: body.takenAt,
  })
  return json({ ok: true })
})

export const disconnect = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (owner) await ctx.runMutation(internal.notes.mutations.forget, { owner })
  return json({ ok: true })
})

