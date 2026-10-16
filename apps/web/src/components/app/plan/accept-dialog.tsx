import { useState } from 'react'
import type { Plan } from './plan-blocks'
import { useLocalQuery } from '@/state/hooks'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** Brainstorming notes in the plan that have no To-do list yet. */
export function unlinkedNotes(plan: Plan) {
  const picked = new Set([...plan.deep, ...plan.important])
  const notes = new Map<string, string>()
  for (const c of plan.candidates)
    if (picked.has(c.key) && c.key.startsWith('note:') && c.note && !c.note.listId)
      notes.set(c.note.noteId, c.note.noteTitle)
  return [...notes].map(([noteId, title]) => ({ noteId, title }))
}

/**
 * Asks where each unlinked note's tasks should go before accepting. The
 * choice is saved on the note, so it is asked once per note.
 */
export function AcceptDialog({
  open,
  onOpenChange,
  notes,
  accepting,
  onAccept,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  notes: Array<{ noteId: string; title: string }>
  accepting: boolean
  onAccept: (lists: Array<{ noteId: string; listId: string }>) => void
}) {
  const lists = useLocalQuery('GetUserListsForMove', { searchTerm: undefined })
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const workspaces = new Map<string, typeof lists>()
  for (const list of lists)
    workspaces.set(list.workspaceTitle, [
      ...(workspaces.get(list.workspaceTitle) ?? []),
      list,
    ])
  const ready = notes.every((note) => chosen[note.noteId])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Where should these notes’ tasks go?</DialogTitle>
          <DialogDescription>
            Each brainstorming note sends its tasks to one list. Notes
            remembers it for next time.
          </DialogDescription>
        </DialogHeader>
        {lists.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You have no lists yet. Create a workspace and a list first.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {notes.map((note) => (
              <label key={note.noteId} className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">{note.title || 'Untitled'}</span>
                <Select
                  value={chosen[note.noteId] ?? ''}
                  onValueChange={(listId) =>
                    setChosen((current) => ({ ...current, [note.noteId]: listId }))
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose a list" />
                  </SelectTrigger>
                  <SelectContent>
                    {[...workspaces].map(([workspace, items]) => (
                      <SelectGroup key={workspace}>
                        <SelectLabel className="label-meta">{workspace}</SelectLabel>
                        {items.map((list) => (
                          <SelectItem key={list._id} value={list._id}>
                            {list.title}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!ready || accepting}
            onClick={() =>
              onAccept(
                notes.map((note) => ({ noteId: note.noteId, listId: chosen[note.noteId] })),
              )
            }
          >
            {accepting ? 'Accepting…' : 'Accept plan'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
