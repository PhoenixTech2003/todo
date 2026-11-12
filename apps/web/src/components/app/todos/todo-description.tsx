import {
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useConvex } from 'convex/react'
import '@todo/description/editor.css'
import type { DescriptionSession } from '@todo/description'
import type { Todo } from '@/types/global'
import { openTodoDescription } from '@/state/description'
import { useLocalUserId } from '@/state/session'
import { Skeleton } from '@/components/ui/skeleton'

// Tiptap and Automerge are heavy; only a todo's page loads them.
const DescriptionEditor = lazy(() =>
  import('@todo/description/editor').then((mod) => ({
    default: mod.DescriptionEditor,
  })),
)

/** The todo's description, edited in place and synced like a Notes note. */
export function TodoDescription({ todo }: { todo: Todo }) {
  const client = useConvex()
  const userId = useLocalUserId()
  // The legacy text only seeds the document; later changes must not reopen it.
  const legacy = useRef(todo.description ?? '')
  const [session, setSession] = useState<DescriptionSession>()
  const [error, setError] = useState('')
  useEffect(() => {
    if (!userId) return
    let active = true
    let opened: DescriptionSession | undefined
    openTodoDescription(client, userId, todo._id, legacy.current).then(
      (value) => {
        opened = value
        if (active) setSession(value)
        else void value.close()
      },
      (cause: unknown) => active && setError(String(cause)),
    )
    return () => {
      active = false
      setSession(undefined)
      void opened?.close()
    }
  }, [client, userId, todo._id])

  if (error)
    return (
      <p role="alert" className="text-sm text-destructive">
        The description could not be opened. {error}
      </p>
    )
  if (!session) return <EditorSkeleton />
  return (
    <div className="flex flex-1 flex-col gap-2">
      <SyncStatus session={session} />
      <Suspense fallback={<EditorSkeleton />}>
        <DescriptionEditor handle={session.handle} />
      </Suspense>
    </div>
  )
}

function SyncStatus({ session }: { session: DescriptionSession }) {
  const status = useSyncExternalStore(session.onStatus, session.getStatus)
  const online = useSyncExternalStore(
    (listener) => {
      window.addEventListener('online', listener)
      window.addEventListener('offline', listener)
      return () => {
        window.removeEventListener('online', listener)
        window.removeEventListener('offline', listener)
      }
    },
    () => navigator.onLine,
  )
  const label = !online
    ? 'Saved on this device'
    : status.error
      ? 'Saved on this device · sync needs attention'
      : status.pending || status.saving
        ? 'Saved locally · syncing…'
        : 'Synced'
  return (
    <span
      role="status"
      title={status.error || undefined}
      className="self-end font-mono text-[10px] text-muted-foreground"
    >
      {label}
    </span>
  )
}

function EditorSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <Skeleton className="h-9 w-full rounded-md" />
      <Skeleton className="h-4 w-3/4 rounded" />
      <Skeleton className="h-4 w-1/2 rounded" />
    </div>
  )
}
