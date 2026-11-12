import { useAction, useQuery } from 'convex/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '@todo/backend/convex/_generated/api'
import type { FunctionReturnType } from 'convex/server'

export type NoteTask = NonNullable<
  FunctionReturnType<typeof api.notes.calendar.noteCalendar>
>['tasks'][number]

const taskKey = (task: NoteTask) => `${task.noteId}:${task.entryId}`

/**
 * Brainstorming tasks in Notes due from one day to another, live: Notes sends
 * a fresh snapshot after every change. Moves show at once, until the snapshot
 * that includes them arrives. Empty when Notes isn't connected.
 */
export function useNoteCalendar(from: string, to: string) {
  const connection = useQuery(api.notes.queries.connection)
  const snapshot = useQuery(
    api.notes.calendar.noteCalendar,
    connection ? {} : 'skip',
  )
  const fill = useAction(api.notes.actions.syncNoteCalendar)
  const reschedule = useAction(api.notes.actions.rescheduleNoteTask)
  const transferTask = useAction(api.notes.actions.transferNoteTask)
  const completeTask = useAction(api.notes.actions.completeNoteTask)
  const filled = useRef(false)
  // Moves made since the snapshot taken at `after`.
  const [moves, setMoves] = useState<{
    after: number
    due: Record<string, string>
  }>({ after: 0, due: {} })
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set())

  // A connection made before snapshots existed fills its first one here.
  useEffect(() => {
    if (!connection || snapshot !== null || filled.current) return
    filled.current = true
    fill().catch(() => undefined)
  }, [connection, snapshot, fill])

  const syncedAt = snapshot?.syncedAt ?? 0
  const moved = syncedAt > moves.after ? {} : moves.due
  const tasks = connection
    ? (snapshot?.tasks ?? []).flatMap((task) => {
        if (sending.has(taskKey(task))) return []
        const dueDate = moved[taskKey(task)] ?? task.dueDate
        return dueDate && dueDate >= from && dueDate <= to
          ? [{ ...task, dueDate }]
          : []
      })
    : []

  /** Moves a task to another day, keeping its time; an empty day takes it off. */
  async function moveToDate(task: NoteTask, dueDate: string) {
    setMoves({ after: syncedAt, due: { ...moved, [taskKey(task)]: dueDate } })
    try {
      await reschedule({
        noteId: task.noteId,
        entryId: task.entryId,
        dueDate,
        dueTime: dueDate ? task.dueTime : '',
      })
    } catch (error) {
      setMoves((current) => ({
        ...current,
        due: Object.fromEntries(
          Object.entries(current.due).filter(([key]) => key !== taskKey(task)),
        ),
      }))
      throw error
    }
  }

  /** Makes the task a todo in its note's list, or the inbox; Notes then marks it transferred. */
  async function transfer(task: NoteTask) {
    const key = taskKey(task)
    setSending((current) => new Set(current).add(key))
    try {
      await transferTask({
        noteId: task.noteId,
        entryId: task.entryId,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
    } finally {
      // The calendar query leaves it out from now on, as a todo shows instead.
      setSending((current) => {
        const next = new Set(current)
        next.delete(key)
        return next
      })
    }
  }

  /** Ticks a task or subtask off in its note; it leaves the calendar. */
  async function complete(task: NoteTask) {
    const key = taskKey(task)
    setSending((current) => new Set(current).add(key))
    try {
      await completeTask({
        noteId: task.noteId,
        entryId: task.entryId,
        completed: true,
      })
    } catch (error) {
      setSending((current) => {
        const next = new Set(current)
        next.delete(key)
        return next
      })
      throw error
    }
  }

  return {
    tasks,
    transfer,
    complete,
    moveToDate,
    removeFromDate: (task: NoteTask) => moveToDate(task, ''),
  }
}
