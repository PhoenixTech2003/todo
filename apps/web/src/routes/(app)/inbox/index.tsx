import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { format } from 'date-fns'
import { usePages } from '@todo/backend/paging'
import { isSilenced } from '@todo/backend/convex/todos/silence'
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
  component: InboxPage,
})
function InboxPage() {
  const today = format(useNow(), 'yyyy-MM-dd')
  const [capture, setCapture] = useState(0)
  const notes = useNoteListTasks()
  const groups = [
    {
      name: 'Overdue',
      todos: useLocalQuery('GetAllOverdueTodos', {}),
    },
    {
      name: 'Unfiled',
      todos: useLocalQuery('GetInboxPendingTodos', {}),
    },
    {
      name: 'Upcoming',
      todos: useLocalQuery('GetAllUpcomingTodos', { today }),
    },
    {
      name: 'Silenced',
      todos: useLocalQuery('GetSilencedTodos', {}),
    },
    {
      name: 'Completed',
      todos: useLocalQuery('GetInboxCompletedTodos', {}),
    },
  ]
  const [filter, select] = useState('All')
  const showNotes =
    filter === 'All' && shownNoteTasks(notes.tasks, {}).length > 0
  const shown = groups
    .map((g) =>
      filter === 'All' && g.name === 'Unfiled'
        ? {
            ...g,
            todos: g.todos.filter(
              (t) => !t.dueDate || t.dueDate < today || isSilenced(t),
            ),
          }
        : g,
    )
    // Silenced tasks have their own tab; in All they stay out of the way.
    .filter(
      (g) =>
        g.todos.length &&
        (filter === 'All' ? g.name !== 'Silenced' : filter === g.name),
    )
  return (
    <Collection
      title="Inbox"
      kind="inbox"
      summary="Capture a task now. Give it a home later."
    >
      <div className="inbox-content">
        <aside className="inbox-side">
          <div
            className="inbox-filters"
            role="group"
            aria-label="Inbox sections"
          >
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
          <CreateTodoDialog
            title="Capture"
            description="Add a task to your inbox."
            buttonLabel="Add task"
            className="w-full"
          />
        </aside>
        <div className="min-w-0 space-y-4">
          <QuickCapture
            onSave={() => {
              select('Unfiled')
              setCapture((n) => n + 1)
            }}
          />
          {showNotes && <NoteTasksSection notes={notes} />}
          {shown.map((group) => (
            <InboxGroup key={filter + group.name + capture} {...group} />
          ))}
          {!showNotes && !shown.length && (
            <p className="journal-empty">
              {filter === 'All'
                ? 'Your inbox is clear.'
                : filter === 'Silenced'
                  ? 'No silenced tasks. Silence a repeating task from its menu.'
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
}: {
  name: string
  todos: Array<Todo & { location?: TodoLocation }>
}) {
  const page = usePages(todos)
  return (
    <Docket>
      <DocketHeader
        label={
          ['Overdue', 'Upcoming', 'Silenced'].includes(name)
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
