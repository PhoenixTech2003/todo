import { createFileRoute } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { z } from 'zod'
import { Search } from 'lucide-react'
import { formatForDisplay } from '@tanstack/react-hotkeys'
import { useDebouncer } from '@tanstack/react-pacer'
import { useEffect, useRef, useState } from 'react'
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
import { SearchInput } from '@/components/app/search-box'
import { Button } from '@/components/ui/button'

const viewModeSchema = z.object({
  view: z.enum(['list', 'kanban']).optional(),
  searchTerm: z.string().optional(),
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
  const { view: searchView, searchTerm, priority, status } = Route.useSearch()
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
  const [localSearch, setLocalSearch] = useState(searchTerm ?? '')
  const [localPriority, setLocalPriority] = useState(priority ?? 'all')
  const [localStatus, setLocalStatus] = useState(status ?? 'all')
  const [searchOpen, setSearchOpen] = useState(false)
  const pendingSearchRef = useRef<string | null>(null)

  useEffect(() => {
    const urlValue = searchTerm ?? ''
    if (
      pendingSearchRef.current !== null &&
      urlValue !== pendingSearchRef.current
    ) {
      return
    }
    pendingSearchRef.current = null
    setLocalSearch(urlValue)
  }, [searchTerm])

  const handleSearch = (q: string) => {
    pendingSearchRef.current = q
    navigate({
      search: (prev: any) => ({ ...prev, searchTerm: q }),
      replace: true,
    })
  }
  const debouncer = useDebouncer(handleSearch, {
    wait: 200,
  })

  const onSearchChange = (q: string) => {
    setLocalSearch(q)
    debouncer.maybeExecute(q)
  }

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
      <SearchInput
        searchTerm={localSearch}
        onSearch={onSearchChange}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        alwaysVisible={isMobile}
        showTodoFilters={true}
        priority={localPriority}
        onPriorityChange={(val) => {
          setLocalPriority(val as any)
          navigate({
            search: (prev: any) => ({ ...prev, priority: val as any }),
            replace: true,
          })
        }}
        status={localStatus}
        onStatusChange={(val) => {
          setLocalStatus(val as any)
          navigate({
            search: (prev: any) => ({ ...prev, status: val as any }),
            replace: true,
          })
        }}
      />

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
          <Button
            variant="outline"
            size="sm"
            className="hidden sm:inline-flex gap-2 h-8 px-3 rounded-md text-xs"
            onClick={() => setSearchOpen(true)}
            aria-label="Open search"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="font-mono text-[10px] text-muted-foreground">
              {formatForDisplay('Mod+K')}
            </span>
          </Button>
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
          if (searchTerm || priority || status) {
            debouncer.cancel()
            pendingSearchRef.current = null
            setLocalPriority('all')
            setLocalStatus('all')
            setLocalSearch('')
            void navigate({ search: { view: searchView }, replace: true })
          }
        }}
      />
      <section key={capture} className="min-w-0 overflow-hidden">
        {view === 'kanban' && (
          <KanbanBoard
            listId={listId as Id<'lists'>}
            searchTerm={searchTerm}
            priority={priority}
          />
        )}

        {view === 'list' && (
          <div className="space-y-2">
            <NoteTasksSection
              listId={listId}
              notes={notes}
              searchTerm={searchTerm}
              priority={priority}
              status={status}
            />
            {(!status || status === 'all' || status === 'pending') && (
              <ListSection
                tone="pending"
                listId={listId as Id<'lists'>}
                searchTerm={searchTerm}
                priority={priority}
              />
            )}
            {(!status || status === 'all' || status === 'overdue') && (
              <ListSection
                tone="overdue"
                hideEmpty={!status || status === 'all'}
                listId={listId as Id<'lists'>}
                searchTerm={searchTerm}
                priority={priority}
              />
            )}
            {(!status || status === 'all' || status === 'completed') && (
              <ListSection
                tone="completed"
                hideEmpty={!status || status === 'all'}
                listId={listId as Id<'lists'>}
                searchTerm={searchTerm}
                priority={priority}
              />
            )}
          </div>
        )}
      </section>
    </div>
  )
}
