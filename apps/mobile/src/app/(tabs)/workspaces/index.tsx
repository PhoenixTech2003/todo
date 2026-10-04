import { View } from 'react-native'
import { router } from 'expo-router'
import { FolderPlus, Plus } from 'lucide-react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { IndexRow } from '@/components/index-row'
import {
  CardsSkeleton,
  LoadMore,
  useFirstSync,
  usePaged,
} from '@/components/paging'
import {
  Button,
  EmptyState,
  IconButton,
  Screen,
  SearchBar,
} from '@/components/ui'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'

export default function Workspaces() {
  const search$ = useObservable('')
  const searchTerm = useValue(search$).trim() || undefined
  const workspaces = useLocalQuery('getUserWorkspaces', { searchTerm })
  const loading = useFirstSync()
  const page = usePaged(workspaces, searchTerm)
  const lists = useLocalQuery('GetUserListsForMove', {})
  const remove = useLocalMutation('deleteWorkspace')
  const create = () =>
    router.push({ pathname: '/name', params: { kind: 'workspace' } })

  return (
    <Screen
      toolbar={<SearchBar value$={search$} placeholder="Search workspaces" />}
      title="Workspaces"
      subtitle={`${workspaces.length} ${workspaces.length === 1 ? 'workspace' : 'workspaces'}${
        searchTerm ? ` matching “${searchTerm}”` : ''
      }`}
      actions={
        <IconButton
          icon={Plus}
          tone="primary"
          label="New workspace"
          onPress={create}
        />
      }
    >
      {loading ? (
        <CardsSkeleton />
      ) : workspaces.length === 0 ? (
        <EmptyState
          icon={FolderPlus}
          title={searchTerm ? 'No matches' : 'No workspaces yet'}
          body={
            searchTerm
              ? 'Try a different search.'
              : 'Workspaces hold your lists — one for work, one for home, whatever fits.'
          }
          action={
            searchTerm ? undefined : (
              <Button label="Create a workspace" onPress={create} />
            )
          }
        />
      ) : (
        <View className="gap-3">
          {page.visible.map((workspace) => {
            const count = lists.filter(
              (l) => l.workspaceId === workspace._id,
            ).length
            return (
              <IndexRow
                key={workspace._id}
                kind="workspace"
                title={workspace.title}
                detail={count === 1 ? '1 list' : `${count} lists`}
                createdAt={workspace._creationTime}
                href={{
                  pathname: '/workspaces/[workspaceId]',
                  params: { workspaceId: workspace._id },
                }}
                onRename={() =>
                  router.push({
                    pathname: '/name',
                    params: { kind: 'workspace', id: workspace._id },
                  })
                }
                onDelete={() =>
                  remove({ workspaceId: workspace._id })
                    .then(() => showToast('Workspace deleted'))
                    .catch((error: Error) => showToast(error.message, 'error'))
                }
              />
            )
          })}
          <LoadMore standalone remaining={page.remaining} onPress={page.more} />
        </View>
      )}
    </Screen>
  )
}
