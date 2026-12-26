import type { Doc } from '../_generated/dataModel'

type Marks = Partial<Pick<Doc<'todos'>, 'completedAt' | 'overdueAt' | 'dueMoves'>>

/**
 * The moments a wrap reads back: when a todo was finished, when it last fell
 * overdue, and how often its due date was pushed later. Undefined clears.
 */
export function todoMarks(
  previous: Pick<Doc<'todos'>, 'status' | 'dueDate' | 'dueMoves'> | null,
  next: {
    status?: Doc<'todos'>['status']
    dueDate?: string | null
    silence?: unknown
  },
  now = Date.now(),
): Marks {
  const marks: Marks = {}
  if (next.status && next.status !== previous?.status) {
    if (next.status === 'completed') marks.completedAt = now
    else if (previous?.status === 'completed') marks.completedAt = undefined
    if (next.status === 'overdue') marks.overdueAt = now
  }
  // Waiting out a silence is not putting it off.
  if (
    !next.silence &&
    next.dueDate &&
    previous?.dueDate &&
    next.dueDate > previous.dueDate
  )
    marks.dueMoves = (previous.dueMoves ?? 0) + 1
  return marks
}
