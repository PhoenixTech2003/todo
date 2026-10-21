import { FolderInput } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'
import type { Id } from '@todo/backend/convex/_generated/dataModel'
import type { Todo } from '@/types/global'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'

/** Files a todo under another list, or back in the inbox. */
export function useMoveTodo(todo: Todo) {
  const moveTodoToList = useLocalMutation('moveTodoToList')
  return (listId?: Id<'lists'>) =>
    toast.promise(moveTodoToList({ todoId: todo._id, listId }), {
      loading: listId ? 'Moving todo to list...' : 'Moving todo to inbox...',
      success: listId ? 'Todo moved successfully' : 'Todo moved to inbox',
      error: 'Failed to move todo',
    })
}

export function MoveTodoDialog({
  todo,
  open,
  onOpenChange,
}: {
  todo: Todo
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const move = useMoveTodo(todo)
  const availableLists = useLocalQuery('GetUserListsForMove', {
    searchTerm: undefined,
  })
  const groupedLists = useMemo(() => {
    const groups = new Map<string, typeof availableLists>()
    for (const list of availableLists) {
      if (list._id === todo.listId) continue
      const existing = groups.get(list.workspaceTitle) ?? []
      existing.push(list)
      groups.set(list.workspaceTitle, existing)
    }
    return Array.from(groups.entries())
  }, [availableLists, todo.listId])

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Move to list"
      description="Search and select a destination list"
      showCloseButton={false}
      className="max-w-sm"
    >
      <CommandInput placeholder="Find a list…" />
      <CommandList>
        <CommandEmpty>
          <div className="flex flex-col items-center gap-2.5 py-4">
            <div className="rounded-full bg-muted/60 p-3">
              <FolderInput className="size-4 text-muted-foreground/40" />
            </div>
            <p className="text-xs text-muted-foreground/60">
              No matching lists
            </p>
          </div>
        </CommandEmpty>
        {groupedLists.map(([workspace, lists]) => (
          <CommandGroup
            key={workspace}
            heading={workspace}
            className="[&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.15em]"
          >
            {lists.map((list) => (
              <CommandItem
                key={list._id}
                value={`${list.title} ${list.workspaceTitle}`}
                onSelect={() => {
                  move(list._id)
                  onOpenChange(false)
                }}
                className="gap-2.5"
              >
                <span className="size-[6px] rounded-full bg-primary/40 shrink-0" />
                {list.title}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
