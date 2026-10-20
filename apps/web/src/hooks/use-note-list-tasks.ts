import { useAction, useQuery } from 'convex/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@todo/backend/convex/_generated/api'
import type { FunctionReturnType } from 'convex/server'

export type NoteListTask = NonNullable<
  FunctionReturnType<typeof api.notes.lists.noteListTasks>
>['tasks'][number]

const taskKey = (task: NoteListTask) => `${task.noteId}:${task.entryId}`

/**
 * The brainstorming tasks whose note sends them to this list and that are
 * not in To-do yet, live: Notes sends a fresh snapshot after every change.
 * Ticks and transfers show at once, until the snapshot that includes them
 * arrives. Empty when Notes isn't connected.
 */
export function useNoteListTasks(listId?: string) {
  const connection = useQuery(api.notes.queries.connection)
  const snapshot = useQuery(
    api.notes.lists.noteListTasks,
    connection ? (listId === undefined ? {} : { listId }) : 'skip',
  )
  const fill = useAction(api.notes.actions.syncNoteCalendar)
  const complete = useAction(api.notes.actions.completeNoteTask)
  const transferTask = useAction(api.notes.actions.transferNoteTask)
  const filled = useRef(false)
  // Ticks made since the snapshot taken at `after`.
  const [ticks, setTicks] = useState<{
    after: number
    done: Record<string, boolean>
  }>({ after: 0, done: {} })
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set())

  // A snapshot from before Notes sent list tasks fills them in here.
  useEffect(() => {
    if (!connection || snapshot !== null || filled.current) return
    filled.current = true
    fill().catch(() => undefined)
  }, [connection, snapshot, fill])

  const syncedAt = snapshot?.syncedAt ?? 0
  const ticked = syncedAt > ticks.after ? {} : ticks.done
  const tasks = connection
    ? (snapshot?.tasks ?? []).flatMap((task) =>
        sending.has(taskKey(task))
          ? []
          : [{ ...task, completed: ticked[taskKey(task)] ?? task.completed }],
      )
    : []

  const untick = (key: string) =>
    setTicks((current) => ({
      ...current,
      done: Object.fromEntries(
        Object.entries(current.done).filter(([k]) => k !== key),
      ),
    }))

  /** Ticks the task off in its note, or reopens it. */
  async function toggle(task: NoteListTask) {
    const key = taskKey(task)
    const completed = !task.completed
    setTicks({ after: syncedAt, done: { ...ticked, [key]: completed } })
    try {
      await complete({ noteId: task.noteId, entryId: task.entryId, completed })
    } catch (error) {
      untick(key)
      throw error
    }
  }

  /** Makes the task a todo in this list; Notes then marks it transferred. */
  async function transfer(task: NoteListTask) {
    const key = taskKey(task)
    setSending((current) => new Set(current).add(key))
    try {
      await transferTask({
        noteId: task.noteId,
        entryId: task.entryId,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
    } finally {
      // The list query leaves it out from now on.
      setSending((current) => {
        const next = new Set(current)
        next.delete(key)
        return next
      })
    }
  }

  return { tasks, toggle, transfer }
}

/** Whether a todo was transferred from a brainstorming note. */
export function useFromNotes() {
  const ids = useQuery(api.notes.lists.fromNotes)
  const set = useMemo(() => new Set(ids), [ids])
  return (todo: { _id: string; seriesId?: string }) =>
    set.has(todo._id) || (!!todo.seriesId && set.has(todo.seriesId))
}
