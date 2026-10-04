import { describe, it } from 'vitest'
import { selectors, touchReplica } from './selectors'
import type { RecordData, Replica } from './model'

/** A heavy personal account: 6 workspaces, 30 lists, 400 todos, 900 subtasks. */
function replica(): Replica {
  const r: Replica = {}
  const base = { createdBy: 'me', remoteId: 'x', writeId: 'w', updatedAt: 1, deleted: false }
  const add = (row: Partial<RecordData> & { id: string; kind: RecordData['kind'] }) => {
    r[row.id] = { createdAt: Math.random() * 1e12, ...base, ...row } as RecordData
  }
  for (let w = 0; w < 6; w++) add({ id: `w${w}`, kind: 'workspace', title: `Workspace ${w}` })
  for (let l = 0; l < 30; l++) add({ id: `l${l}`, kind: 'lists', title: `List ${l}`, workspaceId: `w${l % 6}` })
  for (let t = 0; t < 400; t++)
    add({
      id: `t${t}`,
      kind: 'todos',
      title: `Todo number ${t}`,
      status: t % 3 === 0 ? 'completed' : 'pending',
      priority: (['high', 'medium', 'low', 'none'] as const)[t % 4],
      listId: t % 5 === 0 ? null : `l${t % 30}`,
      dueDate: `2026-10-${String((t % 28) + 1).padStart(2, '0')}`,
      dueTime: '12:00',
      timeZone: 'UTC',
    })
  for (let s = 0; s < 900; s++)
    add({ id: `s${s}`, kind: 'subTasks', title: `Part ${s}`, todoId: `t${s % 400}`, completed: s % 2 === 0 })
  return r
}

/** The queries mounted once Today, Inbox, Calendar and a list have been visited. */
function tap(r: Replica) {
  selectors.getTodosByDate(r, { date: '2026-10-02' })
  selectors.GetAllOverdueTodos(r, {})
  selectors.GetInboxOverdueTodos(r, {})
  selectors.GetInboxPendingTodos(r, {})
  selectors.GetInboxCompletedTodos(r, {})
  selectors.getTodosForDateRange(r, { startDate: '2026-09-28', endDate: '2026-11-08' })
  selectors.GetOverDueTodos(r, { listId: 'l1' })
  selectors.GetPendingTodos(r, { listId: 'l1' })
  selectors.GetCompletedTodos(r, { listId: 'l1' })
  selectors.GetUserListsForMove(r, {})
  for (let i = 0; i < 12; i++) selectors.GetAllSubtasks(r, { todoId: `t${i}` })
}

describe.skipIf(!process.env.BENCH)('selector cost per tap', () => {
  it('measures', () => {
    const r = replica()
    if (process.env.BENCH === 'cached') touchReplica(r)
    tap(r)
    const runs = 20
    const start = performance.now()
    for (let i = 0; i < runs; i++) {
      r.t1!.status = i % 2 ? 'completed' : 'pending'
      if (process.env.BENCH === 'cached') touchReplica(r)
      tap(r)
    }
    console.log(`selectors per tap: ${((performance.now() - start) / runs).toFixed(1)} ms`)
  })
})
