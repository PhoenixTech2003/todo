import { createFileRoute } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { z } from 'zod'
import { useState } from 'react'
import type { Id } from '@todo/backend/convex/_generated/dataModel'
import { QuickCapture } from '@/components/app/day/quick-capture'
import { ListSection } from '@/components/app/todos/list-section'
import { useLocalQuery } from '@/state/hooks'
import { CreateTodoDialog } from '@/components/app/todos/create-todo-dialog'
import { TodosPageSkeleton } from '@/components/app/todos/todos-page-skeleton'
import { BackButton } from '@/components/app/back-button'
import { NoteTasksSection } from '@/components/app/todos/note-tasks-section'
import { useNoteListTasks } from '@/hooks/use-note-list-tasks'
import { KanbanBoard } from '@/components/app/kanban-board'
import { ViewModeTrigger } from '@/components/app/todos/view-mode'
import { useIsMobile } from '@/hooks/use-mobile'
import { useStoredChoice } from '@/hooks/use-stored-choice'
import { TodoFilters } from '@/components/app/todo-filters'

const viewModeSchema = z.object({
  view: z.enum(['list', 'kanban']).optional(),
  priority: z.enum(['all', 'high', 'medium', 'low', 'none']).optional(),
  status: z.enum(['all', 'pending', 'overdue', 'completed']).optional(),
})

export const Route = createFileRoute(
  '/(app)/dashboard/workspace/$workspaceId/lists/$listId/todos/',
)({
  validateSearch: zodValidator(viewModeSchema),
  pendingComponent: TodosPageSkeleton,
  component: RouteComponent,
})

function RouteComponent() {
  const { listId, workspaceId } = Route.useParams()
  const notes = useNoteListTasks(listId)
  const { view: searchView, priority, status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const isMobile = useIsMobile()
  // The view picked last opens every list, unless the link names one.
  const [storedView, setStoredView] = useStoredChoice('todos-view', [
    'list',
    'kanban',
  ])
  const view = isMobile ? 'list' : (searchView ?? storedView)
  const data = useLocalQuery('GetListDetails', {
    listId,
  })

  const [capture, setCapture] = useState(0)

  if (!data)
    return (
      <div className="p-6">
        <BackButton />
        <p className="mt-4 text-sm text-muted-foreground">
          This list is not available in your local workspace.
        </p>
      </div>
    )

  return (
    <div className="journal flex flex-col min-w-0">
      <header className="journal-heading flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <BackButton />
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold flex items-center gap-2 truncate tracking-tight">
              {data.title}
            </h2>
            <p className="text-xs font-mono text-muted-foreground mt-0.5">
              Task list
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <TodoFilters
            priority={priority}
            status={status}
            onChange={(next) =>
              navigate({
                search: (prev) => ({ ...prev, ...next }),
                replace: true,
              })
            }
          />
          <ViewModeTrigger
            mode={view}
            listId={listId}
            workspaceId={workspaceId}
            onPick={setStoredView}
          />
          <CreateTodoDialog
            listId={listId as Id<'lists'>}
            destination={data.title}
          />
        </div>
      </header>

      <QuickCapture
        listId={listId}
        onSave={() => {
          setCapture((n) => n + 1)
          if (priority || status) {
            void navigate({ search: { view: searchView }, replace: true })
          }
        }}
      />
      <section key={capture} className="min-w-0 overflow-hidden">
        {view === 'kanban' && (
          <KanbanBoard
            listId={listId as Id<'lists'>}
            priority={priority}
          />
        )}

        {view === 'list' && (
          <div className="space-y-2">
            <NoteTasksSection
              listId={listId}
              notes={notes}
                priority={priority}
              status={status}
            />
            {(!status || status === 'all' || status === 'pending') && (
              <ListSection
                tone="pending"
                listId={listId as Id<'lists'>}
                    priority={priority}
              />
            )}
            {(!status || status === 'all' || status === 'overdue') && (
              <ListSection
                tone="overdue"
                hideEmpty={!status || status === 'all'}
                listId={listId as Id<'lists'>}
                    priority={priority}
              />
            )}
            {(!status || status === 'all' || status === 'completed') && (
              <ListSection
                tone="completed"
                hideEmpty={!status || status === 'all'}
                listId={listId as Id<'lists'>}
                    priority={priority}
              />
            )}
          </div>
        )}
      </section>
    </div>
  )
}
