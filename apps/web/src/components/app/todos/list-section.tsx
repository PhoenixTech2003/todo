import { usePages } from '@todo/backend/paging'
import { PaginationController } from '../pagination-controller'
import { Docket, DocketEmpty } from '../docket'
import { TodoCard } from './todo-card'
import { TodoSectionHeading } from './section-heading'
import type { Id } from '@todo/backend/convex/_generated/dataModel'
import { useLocalQuery } from '@/state/hooks'

const sections = {
  pending: ['GetPendingTodos', 'To do', 'No open tasks.'],
  completed: ['GetCompletedTodos', 'Completed', 'No completed tasks yet.'],
  overdue: ['GetOverDueTodos', 'Overdue', 'Nothing overdue.'],
} as const
export function ListSection({
  tone,
  hideEmpty,
  listId,
  priority,
}: {
  hideEmpty?: boolean
  tone: keyof typeof sections
  listId: Id<'lists'>
  priority?: string
}) {
  const [query, title, empty] = sections[tone]
  const filters = {
    listId,
    priority: priority === 'all' ? undefined : priority,
  }
  const tasks = useLocalQuery(query, filters)
  const page = usePages(tasks, filters)
  if (hideEmpty && !tasks.length) return null
  return (
    <Docket className="mb-4">
      <TodoSectionHeading tone={tone} title={title} count={tasks.length} />
      {tasks.length === 0 && <DocketEmpty>{empty}</DocketEmpty>}
      {page.visible.map((todo) => (
        <TodoCard key={todo._id} todo={todo} showLocation={false} />
      ))}
      <PaginationController label={title} page={page.controls} />
    </Docket>
  )
}
