import { useAction } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '@todo/backend/convex/_generated/api'
import type { FunctionReturnType } from 'convex/server'

export type NoteTask = FunctionReturnType<
  typeof api.notes.actions.noteCalendar
>[number]

/**
 * Brainstorming tasks in Notes due from one day to another, and taking one
 * off its day. Empty when Notes isn't connected or can't be reached.
 */
export function useNoteCalendar(from: string, to: string) {
  const load = useAction(api.notes.actions.noteCalendar)
  const reschedule = useAction(api.notes.actions.rescheduleNoteTask)
  const range = `${from}/${to}`
  const [loaded, setLoaded] = useState<{
    range: string
    tasks: Array<NoteTask>
  }>({
    range: '',
    tasks: [],
  })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true
    load({ from, to })
      .then((tasks) => current && setLoaded({ range, tasks }))
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [load, from, to, range, version])

  async function removeFromDate(task: NoteTask) {
    // Gone at once; the reload puts it back if Notes refused.
    setLoaded((current) => ({
      ...current,
      tasks: current.tasks.filter(
        (entry) =>
          entry.noteId !== task.noteId || entry.entryId !== task.entryId,
      ),
    }))
    try {
      await reschedule({
        noteId: task.noteId,
        entryId: task.entryId,
        dueDate: '',
        dueTime: '',
      })
    } finally {
      setVersion((value) => value + 1)
    }
  }

  return { tasks: loaded.range === range ? loaded.tasks : [], removeFromDate }
}
