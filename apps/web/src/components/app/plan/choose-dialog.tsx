import { NotebookPen } from 'lucide-react'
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

/** Every task or habit a slot can take, best first, to pick one by hand. */
export function ChooseDialog({
  open,
  onOpenChange,
  slot,
  keys,
  candidates,
  habits,
  day,
  onPick,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  slot: Slot
  keys: Array<string>
  candidates: Map<string, Candidate>
  habits: Map<string, HabitOption>
  day: string
  onPick: (key: string) => void
}) {
  const rest = slot === 'rest'
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={rest ? 'Choose a habit' : 'Choose a task'}
      description="Listed in the order the plan ranks them."
    >
      <CommandInput placeholder={rest ? 'Find a habit' : 'Find a task'} />
      <CommandList>
        <CommandEmpty>Nothing matches.</CommandEmpty>
        <CommandGroup heading="Best first">
          {keys.map((key) => {
            if (rest) {
              const habit = habits.get(key)
              return habit ? (
                <CommandItem key={key} value={`${habit.title} ${key}`} onSelect={() => onPick(key)}>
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
          })}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
