import { useAction } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '@todo/backend/convex/_generated/api'
import type { FunctionReturnType } from 'convex/server'

export type NoteTaskDetails = NonNullable<
  FunctionReturnType<typeof api.notes.actions.noteTask>
>

type Loaded =
  | { status: 'loading' }
  | { status: 'ready'; details: NoteTaskDetails | null }
  | { status: 'error'; message: string }

/** One brainstorming task as it stands in Notes, with the way to transfer it. */
export function useNoteTask(noteId: string, entryId: string) {
  const read = useAction(api.notes.actions.noteTask)
  const transferTask = useAction(api.notes.actions.transferNoteTask)
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' })

  useEffect(() => {
    let active = true
    read({ noteId, entryId }).then(
      (details) => active && setLoaded({ status: 'ready', details }),
      (error: unknown) =>
        active &&
        setLoaded({
          status: 'error',
          message:
            error instanceof Error &&
            'data' in error &&
            typeof error.data === 'string'
              ? error.data
              : 'Notes could not be reached. Try again.',
        }),
    )
    return () => {
      active = false
    }
  }, [read, noteId, entryId])

  const transfer = () =>
    transferTask({
      noteId,
      entryId,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })

  return { loaded, transfer }
}
