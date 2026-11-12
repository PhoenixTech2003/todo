/** What ordering an entry needs; todos, subtasks and Notes tasks all have it. */
type Ordered = {
  priority?: string | null
  dueDate?: string | null
  dueTime?: string | null
  completed?: boolean | null
}

const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 }

/** Highest priority first; within a priority, earliest due first, undated last. */
export function byPriorityThenDue(a: Ordered, b: Ordered) {
  const rank = (row: Ordered) => PRIORITY_RANK[row.priority ?? ''] ?? 3
  const due = (row: Ordered) =>
    row.dueDate ? `${row.dueDate} ${row.dueTime || '99:99'}` : '￿'
  return rank(a) - rank(b) || due(a).localeCompare(due(b))
}

/** Subtasks: open ones first, each half ordered the way todos are. */
export function bySubtaskOrder(a: Ordered, b: Ordered) {
  return (
    Number(!!a.completed) - Number(!!b.completed) || byPriorityThenDue(a, b)
  )
}
