import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { zodValidator } from '@tanstack/zod-adapter'
import { usePages } from '@todo/backend/paging'
import { CreateListDialog } from '@/components/app/workspace/create-list-dialog'
import { ListsPageSkeleton } from '@/components/app/workspace/lists-page-skeleton'
import { PaginationController } from '@/components/app/pagination-controller'
import { Collection } from '@/components/app/day/collection'
import { useLocalQuery } from '@/state/hooks'
import { ListCard } from '@/components/app/workspace/list-card'

const searchSchema = z.object({
  searchTerm: z.string().optional(),
})

export const Route = createFileRoute(
  '/(app)/dashboard/workspace/$workspaceId/lists/',
)({
  validateSearch: zodValidator(searchSchema),
  pendingComponent: ListsPageSkeleton,
  component: WorkspaceListsPage,
})

function WorkspaceListsPage() {
  const navigate = Route.useNavigate()
  const { searchTerm } = Route.useSearch()
  const { workspaceId } = Route.useParams()
  const workspace = useLocalQuery('GetWorkspaceDetails', { workspaceId })
  const items = useLocalQuery('GetWorkspaceLists', { workspaceId, searchTerm })
  const tasks = useLocalQuery('GetOpenTodos', {})
  const page = usePages(items, [workspaceId, searchTerm])
  return (
    <Collection
      title={workspace?.title ?? 'Lists'}
      kind="lists"
      search={searchTerm}
      onSearch={(term) =>
        navigate({
          search: { searchTerm: term || undefined },
          replace: true,
          viewTransition: false,
        })
      }
      summary={items.length === 1 ? '1 list' : items.length + ' lists'}
      action={workspace && <CreateListDialog workspaceId={workspace._id} />}
    >
      <div className="folder-grid">
        {page.visible.map((item) => {
          const n = tasks.filter((t) => t.listId === item._id).length
          return (
            <ListCard
              detail={n === 1 ? '1 open task' : n + ' open tasks'}
              key={item._id}
              listTitle={item.title}
              listItem={item}
            />
          )
        })}
      </div>
      {!items.length && (
        <p className="journal-empty">
          {searchTerm
            ? 'No matching lists.'
            : 'Create your first list to start collecting tasks.'}
        </p>
      )}
      <PaginationController page={page.controls} label="Lists" />
    </Collection>
  )
}
