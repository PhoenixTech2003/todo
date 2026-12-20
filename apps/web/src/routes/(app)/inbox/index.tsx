import { createFileRoute } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { useState } from 'react'
import { format } from 'date-fns'
import { z } from 'zod'
import { usePages } from '@todo/backend/paging'
import type { Todo, TodoLocation } from '@/types/global'
import { QuickCapture } from '@/components/app/day/quick-capture'
import { Collection } from '@/components/app/day/collection'
import { useLocalQuery, useNow } from '@/state/hooks'
import { PaginationController } from '@/components/app/pagination-controller'
import { CreateTodoDialog } from '@/components/app/todos/create-todo-dialog'
import { TodoCard } from '@/components/app/todos/todo-card'
import {
  NoteTasksSection,
  shownNoteTasks,
} from '@/components/app/todos/note-tasks-section'
import { useNoteListTasks } from '@/hooks/use-note-list-tasks'
import { Docket, DocketHeader } from '@/components/app/docket'

export const Route = createFileRoute('/(app)/inbox/')({
  validateSearch: zodValidator(z.object({ searchTerm: z.string().optional() })),
  component: InboxPage,
})
function InboxPage() {
  const today = format(useNow(), 'yyyy-MM-dd')
  const { searchTerm } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [capture, setCapture] = useState(0)
  const notes = useNoteListTasks()
  const groups = [
    {
      name: 'Overdue',
      todos: useLocalQuery('GetAllOverdueTodos', { searchTerm }),
    },
    {
      name: 'Unfiled',
      todos: useLocalQuery('GetInboxPendingTodos', { searchTerm }),
    },
    {
      name: 'Upcoming',
      todos: useLocalQuery('GetAllUpcomingTodos', { today, searchTerm }),
    },
    {
      name: 'Completed',
      todos: useLocalQuery('GetInboxCompletedTodos', { searchTerm }),
    },
  ]
  const [filter, select] = useState('All')
  const showNotes =
    filter === 'All' && shownNoteTasks(notes.tasks, { searchTerm }).length > 0
  const shown = groups
    .map((g) =>
      filter === 'All' && g.name === 'Unfiled'
        ? {
            ...g,
            todos: g.todos.filter((t) => !t.dueDate || t.dueDate < today),
          }
        : g,
    )
    .filter((g) => g.todos.length && (filter === 'All' || filter === g.name))
  return (
    <Collection
      title="Inbox"
      kind="inbox"
      summary="Capture a task now. Give it a home later."
      search={searchTerm}
      onSearch={(term) =>
        navigate({
          search: { searchTerm: term || undefined },
          replace: true,
          viewTransition: false,
        })
      }
      action={
        <CreateTodoDialog
          title="Capture"
          description="Add a task to your inbox."
          buttonLabel="Add task"
        />
      }
    >
      <div className="inbox-content">
        <div className="inbox-filters" role="group" aria-label="Inbox sections">
          {['All', ...groups.map((g) => g.name)].map((name, i) => (
            <button
              key={name}
              aria-pressed={filter === name}
              onClick={() => select(name)}
            >
              {name}
              {i > 0 && <span>{groups[i - 1].todos.length}</span>}
            </button>
          ))}
        </div>
        <div className="min-w-0 space-y-4">
          <QuickCapture
            onSave={() => {
              select('Unfiled')
              setCapture((n) => n + 1)
              if (searchTerm) void navigate({ search: {}, replace: true })
            }}
          />
          {showNotes && (
            <NoteTasksSection notes={notes} searchTerm={searchTerm} />
          )}
          {shown.map((group) => (
            <InboxGroup
              key={filter + group.name + capture}
              {...group}
              searchTerm={searchTerm}
            />
          ))}
          {!showNotes && !shown.length && (
            <p className="journal-empty">
              {searchTerm
                ? 'No matching tasks.'
                : filter === 'All'
                  ? 'Your inbox is clear.'
                  : 'No tasks in this section.'}
            </p>
          )}
        </div>
      </div>
    </Collection>
  )
}
function InboxGroup({
  name,
  todos,
  searchTerm,
}: {
  name: string
  todos: Array<Todo & { location?: TodoLocation }>
  searchTerm?: string
}) {
  const page = usePages(todos, searchTerm)
  return (
    <Docket>
      <DocketHeader
        label={
          name === 'Overdue' || name === 'Upcoming'
            ? name + ' across all lists'
            : name
        }
        count={todos.length}
        urgent={name === 'Overdue'}
      />
      {page.visible.map((todo) => (
        <TodoCard key={todo._id} todo={todo} />
      ))}
      <PaginationController label={name} page={page.controls} />
    </Docket>
  )
}
