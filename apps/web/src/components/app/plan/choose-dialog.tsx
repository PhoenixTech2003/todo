import { useState } from 'react'
import { NotebookPen, Plus } from 'lucide-react'
import { reason } from '@todo/backend/convex/planner/edit'
import type { Slot } from '@todo/backend/convex/planner/rank'
import type {
  Candidate,
  HabitOption,
} from '@todo/backend/convex/planner/validators'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'

/** The best pick for a slot, then every other task or habit it can take. */
export function ChooseDialog({
  open,
  onOpenChange,
  slot,
  keys,
  candidates,
  habits,
  day,
  onPick,
  onCreate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  slot: Slot
  keys: Array<string>
  candidates: Map<string, Candidate>
  habits: Map<string, HabitOption>
  day: string
  onPick: (key: string) => void
  /** Makes a todo with this title for the slot. */
  onCreate?: (title: string) => void
}) {
  const rest = slot === 'rest'
  const [search, setSearch] = useState('')
  const title = search.trim()
  const [best, ...others] = keys
  const item = (key: string) => {
    if (rest) {
      const habit = habits.get(key)
      return habit ? (
        <CommandItem
          key={key}
          value={`${habit.title} ${key}`}
          onSelect={() => onPick(key)}
        >
          <span className="min-w-0 flex-1 truncate">{habit.title}</span>
          {habit.focus && (
            <span className="label-meta text-chart-3">In focus</span>
          )}
        </CommandItem>
      ) : null
    }
    const candidate = candidates.get(key)
    return candidate ? (
      <CommandItem
        key={key}
        value={`${candidate.title} ${key}`}
        onSelect={() => onPick(key)}
        className="flex-col items-start gap-0.5"
      >
        <span className="w-full truncate font-medium">{candidate.title}</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {reason(candidate, day)}
          {candidate.location && <span>{candidate.location}</span>}
          {candidate.note && (
            <span className="inline-flex items-center gap-1">
              <NotebookPen className="size-3!" /> Notes
            </span>
          )}
        </span>
      </CommandItem>
    ) : null
  }
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={rest ? 'Choose a habit' : 'Choose a task'}
      description="The best pick first, then everything else in ranked order."
    >
      <CommandInput
        value={search}
        onValueChange={setSearch}
        placeholder={
          rest
            ? 'Find a habit'
            : onCreate
              ? 'Find or create a task'
              : 'Find a task'
        }
      />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
        {!rest && onCreate && title && (
          <CommandGroup forceMount>
            <CommandItem
              forceMount
              value={`create ${title}`}
              onSelect={() => onCreate(title)}
            >
              <Plus /> Create “{title}”
            </CommandItem>
          </CommandGroup>
        )}
        {best && <CommandGroup heading="Best pick">{item(best)}</CommandGroup>}
        {others.length > 0 && (
          <CommandGroup heading="All available">
            {others.map(item)}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  )
}
