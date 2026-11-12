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
import { Button } from '@/components/ui/button'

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
  /** Opens the create task slip for a todo that fills the slot. */
  onCreate?: () => void
}) {
  const rest = slot === 'rest'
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
        value={`${candidate.title} ${candidate.parent?.title ?? ''} ${key}`}
        onSelect={() => onPick(key)}
        className="flex-col items-start gap-0.5"
      >
        <span className="w-full truncate font-medium">{candidate.title}</span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {candidate.parent && (
            <span className="max-w-40 truncate">↳ {candidate.parent.title}</span>
          )}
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
      {/* pr-10 keeps the + clear of the dialog's close X; the row carries the
          divider so it spans the full width. */}
      <div className="flex items-center gap-1 border-b pr-10 **:data-[slot=command-input-wrapper]:border-b-0">
        <div className="min-w-0 flex-1">
          <CommandInput placeholder={rest ? 'Find a habit' : 'Find a task'} />
        </div>
        {!rest && onCreate && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Create a task for this slot"
            title="Create a task for this slot"
            onClick={onCreate}
          >
            <Plus />
          </Button>
        )}
      </div>
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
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
