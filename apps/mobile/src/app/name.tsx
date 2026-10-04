import { router, useLocalSearchParams } from 'expo-router'
import { useObservable, useValue } from '@legendapp/state/react'
import { Button, Field, SheetBody, SheetTitle } from '@/components/ui'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'

/** Create or rename a workspace or a list. */
export default function NameSheet() {
  const { kind, id, workspaceId } = useLocalSearchParams<{
    kind: 'workspace' | 'list'
    id?: string
    workspaceId?: string
  }>()
  const workspace = useLocalQuery(
    'GetWorkspaceDetails',
    kind === 'workspace' && id ? { workspaceId: id } : 'skip',
  )
  const list = useLocalQuery(
    'GetListDetails',
    kind === 'list' && id ? { listId: id } : 'skip',
  )
  const createWorkspace = useLocalMutation('createWorkspace')
  const renameWorkspace = useLocalMutation('updateWorkspaceDetails')
  const createList = useLocalMutation('createList')
  const renameList = useLocalMutation('updatelistDetails')
  const title$ = useObservable((workspace ?? list)?.title ?? '')
  const title = useValue(title$)
  const noun = kind === 'workspace' ? 'workspace' : 'list'

  const save = () => {
    const value = title$.peek()
    const action =
      kind === 'workspace'
        ? id
          ? renameWorkspace({ workspaceId: id, title: value })
          : createWorkspace({ title: value })
        : id
          ? renameList({ listId: id, title: value })
          : createList({ title: value, workspaceId: workspaceId! })
    action
      .then(() => router.back())
      .catch((error: Error) => showToast(error.message, 'error'))
  }

  return (
    <SheetBody>
      <SheetTitle title={id ? `Rename ${noun}` : `New ${noun}`} />
      <Field
        value$={title$}
        placeholder={
          kind === 'workspace'
            ? 'Work, Home, Side project…'
            : 'This week, Errands…'
        }
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => title.trim() && save()}
      />
      <Button
        label={id ? 'Save' : `Create ${noun}`}
        disabled={!title.trim()}
        onPress={save}
      />
    </SheetBody>
  )
}
