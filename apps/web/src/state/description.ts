import { api } from '@todo/backend/convex/_generated/api'
import type { ConvexReactClient } from 'convex/react'
import type { DescriptionSession, DescriptionStorage } from '@todo/description'

const STORE = 'documents'

/** One IndexedDB database per account, holding each todo's document. */
function database(userId: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(`twodo-descriptions-${userId}`, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function storage(userId: string, todoId: string): DescriptionStorage {
  const run = async <T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest,
  ) => {
    const db = await database(userId)
    try {
      return await new Promise<T>((resolve, reject) => {
        const request = action(db.transaction(STORE, mode).objectStore(STORE))
        request.onsuccess = () => resolve(request.result as T)
        request.onerror = () => reject(request.error)
      })
    } finally {
      db.close()
    }
  }
  return {
    load: () => run<Uint8Array | undefined>('readonly', (s) => s.get(todoId)),
    save: (doc) => run('readwrite', (s) => s.put(doc, todoId)),
  }
}

const offline = () => new Error('Offline; saved on this device.')

/**
 * Opens a todo's description on this device and keeps it synced while open.
 * `legacy` is the plain-text description it had before the editor.
 */
export async function openTodoDescription(
  client: ConvexReactClient,
  userId: string,
  todoId: string,
  legacy: string,
): Promise<DescriptionSession> {
  const { descriptionSeed, openDescription } = await import('@todo/description')
  const session = await openDescription({
    seed: await descriptionSeed(legacy),
    storage: storage(userId, todoId),
    transport: {
      pull: async (after) => {
        if (!navigator.onLine) throw offline()
        const rows = await client.query(api.descriptions.queries.changes, {
          todoId,
          after,
        })
        return (
          rows?.map((row) => ({
            sequence: row.sequence,
            data: new Uint8Array(row.data),
          })) ?? null
        )
      },
      push: async (changes) => {
        if (!navigator.onLine) throw offline()
        return client.mutation(api.descriptions.mutations.append, {
          todoId,
          changes: changes.map((change) => change.slice().buffer),
        })
      },
    },
  })
  // Another device saved, the todo synced, or the connection came back.
  const unsubscribe = client
    .watchQuery(api.descriptions.queries.head, { todoId })
    .onUpdate(() => session.poke())
  const poke = () => session.poke()
  window.addEventListener('online', poke)
  const close = session.close
  session.close = async () => {
    unsubscribe()
    window.removeEventListener('online', poke)
    await close()
  }
  return session
}
