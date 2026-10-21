import { observable } from '@legendapp/state'
import { createMMKV } from 'react-native-mmkv'
import { Base64 } from 'convex/values'
import { api } from '@todo/backend/convex/_generated/api'
import { convex } from '@/lib/convex'
import { network$ } from './network'
import { persisted } from './storage'

/** Each todo's description document, as the editor's web view last saved it. */
const documents = createMMKV({ id: 'todo-descriptions' })

/**
 * The first lines of each description, for the todo screen. Refreshed when
 * the editor saves, so it can trail edits made on another device.
 */
export const descriptionExcerpts$ = observable(
  persisted<Record<string, string>>({
    initial: {},
    persist: { name: 'todo-description-excerpts-v1' },
  }),
)

const offline = () => new Error('Offline; saved on this device.')

/** The actions the description editor's web view uses, for one todo. */
export function descriptionBridge(userId: string, todoId: string) {
  const key = `${userId}:${todoId}`
  return {
    load: async () => documents.getString(key) ?? null,
    save: async (doc: string, excerpt: string) => {
      documents.set(key, doc)
      descriptionExcerpts$[todoId].set(excerpt)
    },
    pull: async (after: number) => {
      if (!network$.connected.peek()) throw offline()
      const rows = await convex.query(api.descriptions.queries.changes, {
        todoId,
        after,
      })
      return (
        rows?.map((row) => ({
          sequence: row.sequence,
          data: Base64.fromByteArray(new Uint8Array(row.data)),
        })) ?? null
      )
    },
    push: async (changes: Array<string>) => {
      if (!network$.connected.peek()) throw offline()
      return convex.mutation(api.descriptions.mutations.append, {
        todoId,
        changes: changes.map(
          (change) => Base64.toByteArray(change).buffer as ArrayBuffer,
        ),
      })
    },
  }
}
