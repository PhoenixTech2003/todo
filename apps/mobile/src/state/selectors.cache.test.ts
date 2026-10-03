import { observable, observe } from '@legendapp/state'
import { describe, expect, it } from 'vitest'
import { selectors, touchReplica } from './selectors'
import type { RecordData, Replica } from './model'

const todo = (id: string, status: RecordData['status']): RecordData => ({
  id,
  kind: 'todos',
  title: id,
  status,
  priority: 'none',
  listId: null,
  createdBy: 'me',
  createdAt: 1,
  updatedAt: 1,
  deleted: false,
  remoteId: '',
  writeId: '',
})

describe('selector snapshots', () => {
  it('never serve a stale snapshot to a subscriber reacting to a change', () => {
    const records$ = observable<Replica>({ a: todo('a', 'pending') })
    touchReplica(records$.peek())
    records$.onChange(() => touchReplica(records$.peek()), { immediate: true })

    const seen: Array<number> = []
    observe(() => {
      records$.get()
      seen.push(selectors.GetInboxCompletedTodos(records$.peek(), {}).length)
    })
    records$.a.status.set('completed')
    records$.b.set(todo('b', 'completed'))
    records$.a.deleted.set(true)
    expect(seen).toEqual([0, 1, 2, 1])
  })

  it('shares one computation between queries within a snapshot', () => {
    const r: Replica = { a: todo('a', 'pending') }
    touchReplica(r)
    const first = selectors.GetInboxPendingTodos(r, {})[0]
    expect(selectors.GetAllOverdueTodos(r, {})).toHaveLength(0)
    expect(selectors.getTodo(r, { todoId: 'a' })).toBe(first)
  })
})
