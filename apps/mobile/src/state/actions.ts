import { changesFor as changes } from '@todo/backend/convex/sync/changes'
import { newId } from '@/lib/id'
import type { ActionArgs } from '@todo/backend/convex/sync/changes'
import type { Replica } from './model'

export type { ActionArgs, Patch } from '@todo/backend/convex/sync/changes'

/** The shared changes, with IDs this runtime can make. */
export function changesFor<T extends keyof ActionArgs>(
  records: Replica,
  action: T,
  input: ActionArgs[T],
  id: string = newId(),
) {
  return changes(records, action, input, id)
}
