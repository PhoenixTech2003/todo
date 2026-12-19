import { View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { ListPlus, Plus } from 'lucide-react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { IndexRow } from '@/components/index-row'
import { LoadMore, usePaged } from '@/components/paging'
import {
  Button,
  EmptyState,
  IconButton,
  Screen,
  SearchBar,
} from '@/components/ui'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'

export default function WorkspaceLists() {
  const { workspaceId } = useLocalSearchParams<{ workspaceId: string }>()
  const search$ = useObservable('')
  const searchTerm = useValue(search$).trim() || undefined
  const workspace = useLocalQuery('GetWorkspaceDetails', { workspaceId })
  const lists = useLocalQuery('GetWorkspaceLists', { workspaceId, searchTerm })
  const openCounts = useLocalQuery('getOpenCountsByList', {})
  const page = usePaged(lists, searchTerm)
  const remove = useLocalMutation('deleteList')
  const create = () =>
    router.push({ pathname: '/name', params: { kind: 'list', workspaceId } })

  if (!workspace)
    return (
      <Screen title="Not found" back>
        <EmptyState
          icon={ListPlus}
          title="This workspace is gone"
          body="It may have been deleted on another device."
        />
      </Screen>
    )

  return (
    <Screen
      toolbar={<SearchBar value$={search$} placeholder="Search lists" />}
      back
      title={workspace.title}
      subtitle={lists.length === 1 ? '1 list' : `${lists.length} lists`}
      actions={
        <IconButton
          icon={Plus}
          tone="primary"
          label="New list"
          onPress={create}
        />
      }
    >
      {lists.length === 0 ? (
        <EmptyState
          icon={ListPlus}
          title={searchTerm ? 'No matches' : 'No lists yet'}
          body={
            searchTerm
              ? 'Try a different search.'
              : `Lists break ${workspace.title} into the piles you actually work through.`
          }
          action={
            searchTerm ? undefined : (
              <Button label="Create a list" onPress={create} />
            )
          }
        />
      ) : (
        <View className="gap-3">
          {page.visible.map((list) => {
            const open = openCounts[list._id] ?? 0
            return (
              <IndexRow
                key={list._id}
                kind="list"
                title={list.title}
                detail={open === 1 ? '1 open' : `${open} open`}
                createdAt={list._creationTime}
                href={{
                  pathname: '/workspaces/[workspaceId]/[listId]',
                  params: { workspaceId, listId: list._id },
                }}
                onRename={() =>
                  router.push({
                    pathname: '/name',
                    params: { kind: 'list', id: list._id },
                  })
                }
                onDelete={() =>
                  remove({ listId: list._id })
                    .then(() => showToast('List deleted'))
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
