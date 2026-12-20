import { createFileRoute } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { z } from 'zod'
import { usePages } from '@todo/backend/paging'
import { CreateWorkspaceDialog } from '@/components/app/dashboard/create-workspace-dialog'
import { DashboardPageSkeleton } from '@/components/app/dashboard/dashboard-page-skeleton'
import { PaginationController } from '@/components/app/pagination-controller'
import { Collection } from '@/components/app/day/collection'
import { useLocalQuery } from '@/state/hooks'
import { WorkspaceCard } from '@/components/app/dashboard/workspace-card'

const searchSchema = z.object({
  searchTerm: z.string().optional(),
})

export const Route = createFileRoute('/(app)/dashboard/')({
  validateSearch: zodValidator(searchSchema),
  pendingComponent: DashboardPageSkeleton,
  component: DashboardPage,
})

function DashboardPage() {
  const navigate = Route.useNavigate()
  const { searchTerm } = Route.useSearch()
  const items = useLocalQuery('getUserWorkspaces', { searchTerm })
  const lists = useLocalQuery('GetUserListsForMove', {})
  const page = usePages(items, searchTerm)
  return (
    <Collection
      title="Workspaces"
      kind="workspaces"
      search={searchTerm}
      onSearch={(term) =>
        navigate({
          search: { searchTerm: term || undefined },
          replace: true,
          viewTransition: false,
        })
      }
      summary={
        items.length === 1 ? '1 workspace' : items.length + ' workspaces'
      }
      action={<CreateWorkspaceDialog />}
    >
      <div className="folder-grid">
        {page.visible.map((item) => {
          const n = lists.filter((l) => l.workspaceId === item._id).length
          return (
            <WorkspaceCard
              detail={n === 1 ? '1 list' : n + ' lists'}
              key={item._id}
              workspaceData={item}
            />
          )
        })}
      </div>
      {!items.length && (
        <p className="journal-empty">
          {searchTerm
            ? 'No matching workspaces.'
            : 'Create a workspace for a project, a client or an area of your life.'}
        </p>
      )}
      <PaginationController page={page.controls} label="Workspaces" />
    </Collection>
  )
}
