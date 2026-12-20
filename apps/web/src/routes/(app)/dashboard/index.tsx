import { createFileRoute } from '@tanstack/react-router'
import { usePages } from '@todo/backend/paging'
import { CreateWorkspaceDialog } from '@/components/app/dashboard/create-workspace-dialog'
import { DashboardPageSkeleton } from '@/components/app/dashboard/dashboard-page-skeleton'
import { PaginationController } from '@/components/app/pagination-controller'
import { Collection } from '@/components/app/day/collection'
import { useLocalQuery } from '@/state/hooks'
import { WorkspaceCard } from '@/components/app/dashboard/workspace-card'

export const Route = createFileRoute('/(app)/dashboard/')({
  pendingComponent: DashboardPageSkeleton,
  component: DashboardPage,
})

function DashboardPage() {
  const items = useLocalQuery('getUserWorkspaces', {})
  const lists = useLocalQuery('GetUserListsForMove', {})
  const page = usePages(items)
  return (
    <Collection
      title="Workspaces"
      kind="workspaces"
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
          Create a workspace for a project, a client or an area of your life.
        </p>
      )}
      <PaginationController page={page.controls} label="Workspaces" />
    </Collection>
  )
}
