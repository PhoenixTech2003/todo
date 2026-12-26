import { v } from 'convex/values'
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz'
import { bumpHead, deletedAncestor, find, parentOf } from '../sync/model'
import { taskEntryValidator } from '../notes/model'
import { isSilenced } from '../todos/silence'
import { SLOT_SIZE, nextDay, rank } from './rank'
import type { Infer } from 'convex/values'
import type { Doc } from '../_generated/dataModel'
import type { Kind, ParentRows } from '../sync/model'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import type { Candidate, HabitOption } from './validators'

export const DEFAULT_PLAN_TIME = '20:00'
/** How many ranked tasks a draft keeps to swap and choose from. */
export const MAX_CANDIDATES = 100
const MAX_ROWS = 1000

/** A brainstorming note's open tasks, as Notes reports them. */
export const noteTasksValidator = v.object({
  noteId: v.string(),
  noteTitle: v.string(),
  createdAt: v.number(),
  link: v.optional(
    v.object({
      workspaceId: v.string(),
      workspaceTitle: v.string(),
      listId: v.string(),
      listTitle: v.string(),
    }),
  ),
  tasks: v.array(taskEntryValidator),
})
export type NoteTasks = Infer<typeof noteTasksValidator>

export async function allLive<K extends 'workspace' | 'lists' | 'habits'>(
  ctx: QueryCtx,
  kind: K,
  owner: string,
) {
  // One index shape serves all three tables.
  const rows = (await ctx.db
    .query(kind as 'habits')
    .withIndex('sync_owner', (q) => q.eq('createdBy', owner))
    .take(MAX_ROWS)) as Array<Doc<Kind>>
  const live: Array<Doc<K>> = []
  const parents: ParentRows = new Map()
  for (const row of rows)
    if (!(await deletedAncestor(ctx, kind, row, parents)))
      live.push(row as unknown as Doc<K>)
  return live
}

/** A fourth focus habit takes the place of none: the newest pick is undone. */
export async function capFocus(ctx: MutationCtx, habit: Doc<'habits'>) {
  const focused = (await allLive(ctx, 'habits', habit.createdBy)).filter(
    (other) => other.focus && other._id !== habit._id,
  )
  if (focused.length < SLOT_SIZE.rest) return
  await ctx.db.patch(habit._id, { focus: false, updatedAt: Date.now() })
  await bumpHead(ctx, habit.createdBy, { calendar: false })
}

export const localDay = (timeZone: string, at: number) =>
  formatInTimeZone(at, timeZone, 'yyyy-MM-dd')

/** The first moment after `now` that reads `time` on the clock in `timeZone`. */
export function nextRunAt(time: string, timeZone: string, now: number) {
  let day = localDay(timeZone, now)
  for (let i = 0; i < 3; i++) {
    const at = fromZonedTime(`${day}T${time}`, timeZone).getTime()
    if (at > now) return at
    day = nextDay(day)
  }
  return now + 24 * 60 * 60_000
}

export function isTimeZone(value: string) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value })
    return true
  } catch {
    return false
  }
}

/**
 * Open todos, with the titles of their open subtasks, and those subtasks as
 * candidates of their own. A subtask without a priority or a due date takes
 * its todo's, so it ranks with the work it is part of.
 */
export async function todoCandidates(ctx: QueryCtx, owner: string) {
  const result: Array<Candidate> = []
  const rows: ParentRows = new Map()
  /** `Workspace › List` for a todo's list. */
  const placeOf = async (todo: Doc<'todos'>) => {
    const list = (await parentOf(ctx, 'todos', todo, rows)) as Doc<'lists'> | null
    if (!list) return 'Inbox'
    const workspace = (await parentOf(ctx, 'lists', list, rows)) as Doc<'workspace'> | null
    return workspace ? `${workspace.title} › ${list.title}` : list.title
  }
  for (const status of ['pending', 'overdue'] as const) {
    const todos = await ctx.db
      .query('todos')
      .withIndex('by_createdBy_status', (q) =>
        q.eq('createdBy', owner).eq('status', status),
      )
      .take(MAX_ROWS)
    for (const todo of todos) {
      if (isSilenced(todo)) continue
      if (await deletedAncestor(ctx, 'todos', todo, rows)) continue
      const subtasks = await ctx.db
        .query('subTasks')
        .withIndex('by_todo_id', (q) => q.eq('todoId', todo._id))
        .take(50)
      const fromNote = await ctx.db
        .query('noteEntries')
        .withIndex('by_todoId', (q) => q.eq('todoId', todo._id))
        .first()
      const id = todo.clientId ?? todo._id
      const location = await placeOf(todo)
      const open = subtasks.filter((s) => !s.deleted && !s.completed)
      for (const subtask of open) {
        const subTaskId = subtask.clientId ?? subtask._id
        result.push({
          key: `sub:${subTaskId}`,
          subTaskId,
          location,
          title: subtask.title,
          priority:
            subtask.priority && subtask.priority !== 'none'
              ? subtask.priority
              : todo.priority,
          dueDate: subtask.dueDate ?? todo.dueDate,
          createdAt: subtask.localCreatedAt ?? subtask._creationTime,
          subtasks: [],
          parent: { key: `todo:${id}`, title: todo.title },
        })
      }
      result.push({
        key: `todo:${id}`,
        todoId: id,
        location,
        title: todo.title,
        priority: todo.priority,
        dueDate: todo.dueDate,
        createdAt: todo.localCreatedAt ?? todo._creationTime,
        subtasks: open.map((s) => s.title),
        // Keeps the "from Notes" mark on tasks that came from a note.
        ...(fromNote
          ? {
              note: {
                noteId: fromNote.noteId,
                entryId: fromNote.entryId,
                noteTitle: '',
              },
            }
          : {}),
      })
    }
  }
  return result
}

export function noteCandidates(notes: Array<NoteTasks>): Array<Candidate> {
  return notes.flatMap((note) =>
    note.tasks
      .filter((task) => task.title.trim())
      .flatMap((task, index) => {
        const source = {
          noteId: note.noteId,
          entryId: task.entryId,
          noteTitle: note.noteTitle || 'Untitled',
          listId: note.link?.listId,
          listTitle: note.link
            ? `${note.link.workspaceTitle} › ${note.link.listTitle}`
            : undefined,
        }
        const location = note.link
          ? `${note.link.workspaceTitle} › ${note.link.listTitle}`
          : undefined
        const createdAt = task.createdAt ?? note.createdAt + index
        const parent = {
          key: `note:${note.noteId}:${task.entryId}`,
          title: task.title.trim(),
        }
        // Its open subtasks, ranked with their task's priority and date when
        // they have none of their own. Planning one sends its task to To-do.
        const subtasks: Array<Candidate> = task.subtasks
          .filter((s) => !s.completed && s.title.trim())
          .map((s, at) => ({
            key: `notesub:${note.noteId}:${task.entryId}:${s.entryId}`,
            title: s.title.trim(),
            priority:
              s.priority && s.priority !== 'none' ? s.priority : task.priority,
            dueDate: s.dueDate || task.dueDate || undefined,
            createdAt: createdAt + (at + 1) / 1000,
            location,
            subtasks: [],
            parent,
            note: source,
          }))
        return [...subtasks, {
        key: parent.key,
        title: parent.title,
        priority: task.priority,
        dueDate: task.dueDate || undefined,
        // Older entries lack their own time; their order in the note stands in.
        createdAt,
        location,
        subtasks: subtasks.map((s) => s.title),
        note: source,
      }]
      }),
  )
}

export function habitOptions(habits: Array<Doc<'habits'>>): Array<HabitOption> {
  // The rest block is for doing; a habit to break has nothing to do.
  return habits
    .filter((habit) => habit.goal !== 'break')
    .sort((a, b) => a._creationTime - b._creationTime)
    .map((habit) => ({
      id: habit.clientId ?? habit._id,
      title: habit.title,
      focus: !!habit.focus,
    }))
}

export async function planFor(ctx: QueryCtx, owner: string, date: string) {
  return ctx.db
    .query('plans')
    .withIndex('by_createdBy_and_date', (q) =>
      q.eq('createdBy', owner).eq('date', date),
    )
    .unique()
}

/** What `withLiveTodos` reads of an owner, the same for each of their plans. */
export async function liveTasks(ctx: QueryCtx, owner: string) {
  return {
    todos: await todoCandidates(ctx, owner),
    habits: await allLive(ctx, 'habits', owner),
  }
}

/**
 * The plan as To-do stands now: its tasks and habits read as they are, not
 * as they were at draft time, todos made since its draft join its
 * candidates, so an open slot can take them, and deleted todos leave its
 * candidates and its slots. Done todos stay where the plan uses them. Pass
 * `tasks` to share one read across plans.
 */
export async function withLiveTodos<P extends Doc<'plans'> | null>(
  ctx: QueryCtx,
  plan: P,
  tasks?: Awaited<ReturnType<typeof liveTasks>>,
): Promise<P> {
  if (!plan || plan.status === 'denied') return plan
  const { todos: open, habits: owned } =
    tasks ?? (await liveTasks(ctx, plan.createdBy))
  const live = new Map(open.map((c) => [c.key, c]))
  const used = new Set([...plan.deep, ...plan.important])
  const gone = new Set<string>()
  /** Done todos and subtasks the plan uses, as they read now. */
  const done = new Map<string, Doc<'todos'> | Doc<'subTasks'>>()
  const inToDo = (key: string) => key.startsWith('todo:') || key.startsWith('sub:')
  for (const key of used) {
    if (!inToDo(key) || live.has(key)) continue
    const kind = key.startsWith('sub:') ? 'subTasks' : 'todos'
    const row = await find(ctx, kind, plan.createdBy, key.slice(key.indexOf(':') + 1))
    if (!row || (await deletedAncestor(ctx, kind, row))) gone.add(key)
    else done.set(key, row as Doc<'todos'> | Doc<'subTasks'>)
  }
  const known = new Set(plan.candidates.map((c) => c.key))
  const current = (c: Candidate): Candidate | undefined => {
    if (!inToDo(c.key)) return c
    const fresh = live.get(c.key)
    if (fresh) return fresh
    const row = done.get(c.key)
    if (!row) return undefined
    return {
      ...c,
      title: row.title,
      // A subtask without its own priority or date keeps its todo's.
      priority:
        'status' in row || (row.priority && row.priority !== 'none')
          ? (row.priority ?? c.priority)
          : c.priority,
      dueDate: 'status' in row ? row.dueDate : (row.dueDate ?? c.dueDate),
    }
  }
  const keep = (keys: Array<string>) => keys.filter((key) => !gone.has(key))
  const habits = new Map(
    owned.map((h) => [h.clientId ?? h._id, h]),
  )
  return {
    ...plan,
    candidates: rank(
      [
        ...plan.candidates.flatMap((c) => current(c) ?? []),
        ...open.filter((c) => !known.has(c.key)),
      ],
      plan.date,
    ),
    habits: plan.habits.map((h) => {
      const habit = habits.get(h.id)
      return habit ? { ...h, title: habit.title, focus: !!habit.focus } : h
    }),
    deep: keep(plan.deep),
    important: keep(plan.important),
  }
}
