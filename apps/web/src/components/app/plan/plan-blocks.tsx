import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  NotebookPen,
  Plus,
  Search,
  Shuffle,
  X,
} from 'lucide-react'
import {
  hasRoom,
  move,
  options,
  reason,
  removeAt,
  replaceAt,
  swapAt,
} from '@todo/backend/convex/planner/edit'
import { SLOT_SIZE } from '@todo/backend/convex/planner/rank'
import { ChooseDialog } from './choose-dialog'
import type { Doc } from '@todo/backend/convex/_generated/dataModel'
import type { Slot } from '@todo/backend/convex/planner/rank'
import type { Slots } from '@todo/backend/convex/planner/edit'
import { Docket, DocketHeader, DocketRow } from '@/components/app/docket'
import { PRIORITY_SPINE } from '@/components/app/todos/entry-fields'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type Plan = Doc<'plans'>

/** The three blocks of a 3-3-3 day, in the order the day runs. */
export const BLOCKS: Array<{
  slot: Slot
  title: string
  hint: string
  /** The hours of the working day the block covers. */
  hours: [number, number, number]
  ink: string
}> = [
  {
    slot: 'deep',
    title: 'Deep work',
    hint: 'One high-priority task, broken down by its subtasks.',
    hours: [1, 2, 3],
    ink: 'var(--primary)',
  },
  {
    slot: 'important',
    title: 'Important and urgent',
    hint: 'Medium priority first, topped up by priority and due date.',
    hours: [4, 5, 6],
    ink: 'var(--chart-4)',
  },
  {
    slot: 'rest',
    title: 'Rest, relaxation and maintenance',
    hint: 'Your focus habits.',
    hours: [7, 8, 9],
    ink: 'var(--chart-3)',
  },
]

/**
 * A plan laid against its working day: a ruler of nine hours down the left,
 * cut into three blocks of three, and each block's docket beside its hours.
 */
export function PlanBlocks({
  plan,
  editable,
  done,
  onChange,
}: {
  plan: Plan
  editable: boolean
  /** Done state of the plan's todos and habits, for a day under way. */
  done?: Record<string, boolean>
  onChange?: (slots: Slots) => void
}) {
  const [choosing, setChoosing] = useState<{ slot: Slot; index: number } | null>(
    null,
  )
  const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
  const habits = new Map(plan.habits.map((h) => [h.id, h]))
  const change = (slots: Slots | null) => slots && onChange?.(slots)

  return (
    <ol className="flex flex-col gap-3">
      {BLOCKS.map((block) => {
        const items = plan[block.slot]
        const finished = items.filter((key) =>
          done?.[key.startsWith('todo:') ? key.slice(5) : key],
        ).length
        return (
          <li
            key={block.slot}
            className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3 sm:grid-cols-[2.5rem_minmax(0,1fr)]"
          >
            <HourRuler block={block} filled={done ? finished / SLOT_SIZE[block.slot] : 0} />
            <Docket>
              <DocketHeader
                label={block.title}
                count={done ? undefined : items.length}
              >
                {done && (
                  <span data-numeric className="font-mono text-[11px] text-muted-foreground">
                    {finished}/{items.length} done
                  </span>
                )}
              </DocketHeader>
              {items.map((key, index) => {
                const actions = editable
                  ? {
                      onUp: index > 0 ? () => change(move(plan, block.slot, index, index - 1)) : undefined,
                      onDown:
                        index < items.length - 1
                          ? () => change(move(plan, block.slot, index, index + 1))
                          : undefined,
                      onSwap: options(plan, block.slot).length
                        ? () => change(swapAt(plan, block.slot, index))
                        : undefined,
                      onChoose: () => setChoosing({ slot: block.slot, index }),
                      onRemove: () => change(removeAt(plan, block.slot, index)),
                    }
                  : undefined
                if (block.slot === 'rest') {
                  const habit = habits.get(key)
                  return (
                    <PlanRow
                      key={key}
                      title={habit?.title ?? 'A removed habit'}
                      meta={habit?.focus ? 'Focus habit' : 'Habit'}
                      ink={block.ink}
                      done={done?.[key]}
                      actions={actions}
                    />
                  )
                }
                const candidate = byKey.get(key)
                return candidate ? (
                  <PlanRow
                    key={key}
                    title={candidate.title}
                    meta={reason(candidate, plan.date)}
                    note={candidate.note ? candidate.note.noteTitle || 'Notes' : undefined}
                    ink={PRIORITY_SPINE[candidate.priority]}
                    subtasks={block.slot === 'deep' ? candidate.subtasks : undefined}
                    done={candidate.todoId ? done?.[candidate.todoId] : undefined}
                    actions={actions}
                  />
                ) : null
              })}
              {editable && hasRoom(plan, block.slot) && (
                <OpenSlot
                  what={block.slot === 'rest' ? 'habit' : 'task'}
                  message={openMessage(plan, block)}
                  available={options(plan, block.slot).length > 0}
                  onChoose={() => setChoosing({ slot: block.slot, index: items.length })}
                />
              )}
              {!editable && !items.length && (
                <DocketRow>
                  <p className="text-sm text-muted-foreground">Nothing planned here.</p>
                </DocketRow>
              )}
            </Docket>
          </li>
        )
      })}
      {choosing && (
        <ChooseDialog
          open
          onOpenChange={(open) => !open && setChoosing(null)}
          slot={choosing.slot}
          keys={options(plan, choosing.slot)}
          candidates={byKey}
          habits={habits}
          day={plan.date}
          onPick={(key) => {
            change(replaceAt(plan, choosing.slot, choosing.index, key))
            setChoosing(null)
          }}
        />
      )}
    </ol>
  )
}

/** Three hour marks on the day's ruler; a day under way inks in what's done. */
function HourRuler({
  block,
  filled,
}: {
  block: (typeof BLOCKS)[number]
  filled: number
}) {
  return (
    <div
      aria-hidden="true"
      className="relative flex flex-col justify-between py-2"
      style={{ '--ink': block.ink } as React.CSSProperties}
    >
      <span className="absolute inset-y-0 right-0 w-[3px] rounded-full bg-[color-mix(in_srgb,var(--ink)_22%,transparent)]" />
      <span
        className="absolute top-0 right-0 w-[3px] rounded-full bg-(--ink) transition-[height] duration-[var(--dur-4)] ease-[var(--ease-out)]"
        style={{ height: `${Math.min(1, filled) * 100}%` }}
      />
      {block.hours.map((hour) => (
        <span
          key={hour}
          data-numeric
          className="pr-2.5 text-right font-mono text-[11px] leading-none text-muted-foreground sm:pr-3.5"
        >
          {hour}
        </span>
      ))}
    </div>
  )
}

type RowActions = {
  onUp?: () => void
  onDown?: () => void
  onSwap?: () => void
  onChoose: () => void
  onRemove: () => void
}

function PlanRow({
  title,
  meta,
  note,
  ink,
  subtasks,
  done,
  actions,
}: {
  title: string
  meta: string
  note?: string
  ink: string
  subtasks?: Array<string>
  done?: boolean
  actions?: RowActions
}) {
  return (
    <DocketRow className="hover:bg-accent/40">
      <span
        aria-hidden="true"
        className="absolute top-0 bottom-0 left-0 w-[3px]"
        style={{ background: ink }}
      />
      {done !== undefined && (
        <span
          aria-label={done ? 'Done' : 'Not done yet'}
          className={cn(
            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[6px] border',
            done ? 'border-transparent bg-foreground text-background' : 'border-hairline-strong',
          )}
        >
          {done && <Check className="size-3.5" />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'text-[15px] leading-snug font-medium',
            done && 'text-muted-foreground line-through decoration-primary/70',
          )}
        >
          {title}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>{meta}</span>
          {note !== undefined && (
            <span className="inline-flex items-center gap-1">
              <NotebookPen className="size-3" />
              {note === 'Notes' ? 'From Notes' : `From “${note}”`}
            </span>
          )}
        </p>
        {subtasks && subtasks.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1 border-l border-hairline-strong pl-3">
            {subtasks.map((subtask, i) => (
              <li key={i} className="text-[13px] leading-snug text-foreground/80">
                {subtask}
              </li>
            ))}
          </ul>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <IconAction label="Move up" icon={ArrowUp} onClick={actions.onUp} />
          <IconAction label="Move down" icon={ArrowDown} onClick={actions.onDown} />
          <IconAction label="Swap for the next best" icon={Shuffle} onClick={actions.onSwap} />
          <IconAction label="Choose another" icon={Search} onClick={actions.onChoose} />
          <IconAction label="Remove from the plan" icon={X} onClick={actions.onRemove} />
        </div>
      )}
    </DocketRow>
  )
}

function IconAction({
  label,
  icon: Icon,
  onClick,
}: {
  label: string
  icon: typeof X
  onClick?: () => void
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="size-7 text-muted-foreground"
      aria-label={label}
      title={label}
      disabled={!onClick}
      onClick={onClick}
    >
      <Icon className="size-3.5" />
    </Button>
  )
}

/** What an open slot says: how it fills, or why nothing can fill it. */
function openMessage(plan: Plan, block: (typeof BLOCKS)[number]) {
  if (plan[block.slot].length) return `Room for another ${block.slot === 'rest' ? 'habit' : 'task'}.`
  const available = options(plan, block.slot).length > 0
  if (block.slot === 'rest')
    return available
      ? 'No focus habits yet. Add a habit, or mark up to three as in focus on the Habits page.'
      : 'No habits yet. Create some on the Habits page.'
  if (!available) return 'No other open tasks.'
  if (block.slot === 'deep' && !plan.candidates.some((c) => c.priority === 'high'))
    return 'No high-priority task is open. Choose any task, or keep the morning free.'
  return block.hint
}

function OpenSlot({
  what,
  message,
  available,
  onChoose,
}: {
  what: string
  message: string
  available: boolean
  onChoose: () => void
}) {
  return (
    <DocketRow className="items-center">
      <p className="min-w-0 flex-1 text-sm text-muted-foreground">{message}</p>
      {available && (
        <Button variant="outline" size="sm" onClick={onChoose}>
          <Plus />
          Add a {what}
        </Button>
      )}
    </DocketRow>
  )
}
