import type { ReactNode } from 'react'
import type { Todo } from '@/types/global'
import { Docket, DocketEmpty, DocketHeader } from '@/components/ui'
import {
  LoadMore,
  RowsSkeleton,
  useFirstSync,
  usePaged,
} from '@/components/paging'
import { TodoRow } from './todo-row'
import type { StatusFilter } from './filters'

/** Late, open and struck sheets, in the order they ask to be dealt with. */
export function TodoSections({
  overdue,
  pending,
  completed,
  status,
  showLocation,
  empty = 'Nothing here yet.',
  resetKey,
}: {
  overdue: Array<Todo>
  pending: Array<Todo>
  completed: Array<Todo>
  status: StatusFilter
  showLocation?: boolean
  empty?: string
  /** Paging starts over when this changes, e.g. with the search. */
  resetKey?: unknown
}) {
  const loading = useFirstSync()
  const show = (s: StatusFilter) => status === 'all' || status === s

  if (loading)
    return (
      <Docket>
        <DocketHeader label="To do" />
        <RowsSkeleton rows={4} />
      </Docket>
    )

  return (
    <>
      {show('overdue') && (overdue.length > 0 || status === 'overdue') && (
        <TodoSection
          label="Overdue"
          tone="late"
          todos={overdue}
          showLocation={showLocation}
          resetKey={resetKey}
          empty="Nothing overdue. You’re on top of it."
        />
      )}
      {show('pending') && (
        <TodoSection
          label="To do"
          todos={pending}
          showLocation={showLocation}
          resetKey={resetKey}
          empty={empty}
        />
      )}
      {show('completed') &&
        (completed.length > 0 || status === 'completed') && (
          <TodoSection
            label="Completed"
            tone="done"
            todos={completed}
            showLocation={showLocation}
            resetKey={resetKey}
            empty="Your completed tasks will appear here."
          />
        )}
    </>
  )
}

/** One paged sheet of todos, with its count and an empty message. */
export function TodoSection({
  label,
  tone,
  todos,
  showLocation,
  resetKey,
  empty,
}: {
  label: string
  tone?: 'late' | 'done'
  todos: Array<Todo>
  showLocation?: boolean
  resetKey?: unknown
  empty: ReactNode
}) {
  const { visible, remaining, more } = usePaged(todos, resetKey)
  return (
    <Docket>
      <DocketHeader label={label} count={todos.length} tone={tone} />
      {todos.length === 0 ? (
        <DocketEmpty>{empty}</DocketEmpty>
      ) : (
        visible.map((todo) => (
          <TodoRow key={todo._id} todo={todo} showLocation={showLocation} />
        ))
      )}
      <LoadMore remaining={remaining} onPress={more} />
    </Docket>
  )
}
