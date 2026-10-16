import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Search,
  Shuffle,
  X,
} from 'lucide-react'
import {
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
import type { CSSProperties, ReactNode } from 'react'
import { PRIORITY_SPINE } from '@/components/app/todos/entry-fields'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

export type Plan = Doc<'plans'>

/** The three blocks of a 3-3-3 day, in the order the day runs. */
export const BLOCKS: Array<{
  slot: Slot
  when: string
  title: string
  ink: string
}> = [
  { slot: 'deep', when: 'First 3 hours', title: 'Deep work', ink: 'var(--primary)' },
  {
    slot: 'important',
    when: 'Next 3 hours',
    title: 'Important and urgent',
    ink: 'var(--chart-4)',
  },
  {
    slot: 'rest',
    when: 'Last 3 hours',
    title: 'Rest and maintenance',
    ink: 'var(--chart-3)',
  },
]

type Item = {
  key: string
  title: string
  meta: string
  note?: string
  priorityInk?: string
  subtasks?: Array<string>
  done?: boolean
}

type Edit = {
  swap?: () => void
  choose: () => void
  up?: () => void
  down?: () => void
  remove: () => void
}

/**
 * A 3-3-3 day: a bar of nine hours to read it at a glance, then each block
 * on a timeline, weighted by what it asks of you. Deep work is one large
 * task; the important block is three numbered slots; rest is three habits.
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

  const itemsOf = (slot: Slot): Array<Item> =>
    plan[slot].map((key) => {
      if (slot === 'rest') {
        const habit = habits.get(key)
        return {
          key,
          title: habit?.title ?? 'A removed habit',
          meta: habit?.focus ? 'Focus habit' : 'Habit',
          done: done?.[key],
        }
      }
      const c = byKey.get(key)
      return {
        key,
        title: c?.title ?? 'A removed task',
        meta: c ? reason(c, plan.date) : '',
        note: c?.note ? c.note.noteTitle || 'Notes' : undefined,
        priorityInk: c ? PRIORITY_SPINE[c.priority] : undefined,
        subtasks: c?.subtasks,
        done: c?.todoId ? done?.[c.todoId] : undefined,
      }
    })

  const editFor = (slot: Slot, index: number, count: number): Edit | undefined =>
    editable
      ? {
          swap: options(plan, slot).length
            ? () => change(swapAt(plan, slot, index))
            : undefined,
          choose: () => setChoosing({ slot, index }),
          up: index > 0 ? () => change(move(plan, slot, index, index - 1)) : undefined,
          down:
            index < count - 1
              ? () => change(move(plan, slot, index, index + 1))
              : undefined,
          remove: () => change(removeAt(plan, slot, index)),
        }
      : undefined
  const add = (slot: Slot) =>
    editable && options(plan, slot).length
      ? () => setChoosing({ slot, index: plan[slot].length })
      : undefined

  const deep = itemsOf('deep')
  const important = itemsOf('important')
  const rest = itemsOf('rest')

  return (
    <div className="flex flex-col gap-8">
      <DayBar plan={plan} items={{ deep, important, rest }} tracking={!!done} />

      <ol className="relative flex flex-col gap-9">
        {/* The day's spine, from the first block to the last. */}
        <span
          aria-hidden="true"
          className="absolute top-3 bottom-3 left-[7px] w-px bg-hairline-strong"
        />

        <Block block={BLOCKS[0]}>
          {deep.length ? (
            <DeepCard item={deep[0]} edit={editFor('deep', 0, 1)} />
          ) : (
            <OpenSlot
              big
              label={
                plan.candidates.some((c) => c.priority === 'high')
                  ? 'Choose the one task worth your best hours'
                  : 'No high-priority task is open'
              }
              onAdd={add('deep')}
            />
          )}
        </Block>

        <Block block={BLOCKS[1]}>
          <ol className="flex flex-col gap-2">
            {Array.from({ length: SLOT_SIZE.important }, (_, index) => {
              const item = important.at(index)
              return item ? (
                <TaskRow
                  key={item.key}
                  index={index}
                  item={item}
                  edit={editFor('important', index, important.length)}
                />
              ) : (
                <li key={`open-${index}`}>
                  <OpenSlot
                    index={index}
                    label={index === important.length ? 'Open slot' : ''}
                    onAdd={index === important.length ? add('important') : undefined}
                  />
                </li>
              )
            })}
          </ol>
        </Block>

        <Block block={BLOCKS[2]}>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {Array.from({ length: SLOT_SIZE.rest }, (_, index) => {
              const item = rest.at(index)
              return item ? (
                <HabitTile
                  key={item.key}
                  item={item}
                  edit={editFor('rest', index, rest.length)}
                />
              ) : (
                <li key={`open-${index}`}>
                  <OpenSlot
                    label={
                      index === rest.length
                        ? plan.habits.length
                          ? 'Add a habit'
                          : 'No habits yet'
                        : ''
                    }
                    onAdd={index === rest.length ? add('rest') : undefined}
                    tall
                  />
                </li>
              )
            })}
          </ul>
        </Block>
      </ol>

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
    </div>
  )
}

/**
 * Nine hours in three groups. Planned hours take their block's colour; on a
 * day under way, finished work is solid and the rest is a tint.
 */
function DayBar({
  plan,
  items,
  tracking,
}: {
  plan: Plan
  items: Record<Slot, Array<Item>>
  tracking: boolean
}) {
  const total = plan.deep.length + plan.important.length + plan.rest.length
  return (
    <div>
      <div className="flex gap-2" role="img" aria-label={`${total} of 7 slots planned`}>
        {BLOCKS.map((block) => {
          const list = items[block.slot]
          // Deep work is one task across all three of its hours.
          const cells =
            block.slot === 'deep'
              ? [0, 1, 2].map(() => list.at(0))
              : [0, 1, 2].map((i) => list.at(i))
          return (
            <div key={block.slot} className="flex flex-1 gap-1">
              {cells.map((item, i) => (
                <span
                  key={i}
                  className="h-2.5 flex-1 rounded-full transition-colors duration-[var(--dur-3)]"
                  style={{
                    background: !item
                      ? 'var(--surface-sunken)'
                      : tracking && !item.done
                        ? `color-mix(in srgb, ${block.ink} 28%, transparent)`
                        : block.ink,
                  }}
                />
              ))}
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-2 text-[11px] text-muted-foreground">
        {BLOCKS.map((block) => (
          <span key={block.slot} className="flex-1 truncate">
            {block.title}
          </span>
        ))}
      </div>
    </div>
  )
}

function Block({
  block,
  children,
}: {
  block: (typeof BLOCKS)[number]
  children: ReactNode
}) {
  return (
    <li className="relative pl-8" style={{ '--ink': block.ink } as CSSProperties}>
      <span
        aria-hidden="true"
        className="absolute top-1 left-0 size-[15px] rounded-full border-[3px] border-background bg-(--ink) shadow-[0_0_0_1px_var(--ink)]"
      />
      <header className="mb-3 flex items-baseline gap-3">
        <h4 className="text-lg font-bold tracking-tight">{block.title}</h4>
        <span className="text-xs text-muted-foreground">{block.when}</span>
      </header>
      {children}
    </li>
  )
}

/** The morning's one task, given the room it deserves. */
function DeepCard({ item, edit }: { item: Item; edit?: Edit }) {
  return (
    <article className="group relative overflow-hidden rounded-xl border border-[color-mix(in_srgb,var(--ink)_30%,var(--border))] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))] p-5 shadow-elev-2 sm:p-6">
      <div className="flex items-start gap-3">
        {item.done !== undefined && <DoneMark done={item.done} large />}
        <div className="min-w-0 flex-1">
          <h5
            className={cn(
              'text-2xl leading-tight font-bold tracking-[-0.02em] sm:text-[28px]',
              item.done && 'text-muted-foreground line-through decoration-(--ink)',
            )}
          >
            {item.title}
          </h5>
          <Meta item={item} />
        </div>
        {edit && <ItemMenu edit={edit} />}
      </div>
      {item.subtasks && item.subtasks.length > 0 && (
        <ul className="mt-5 flex flex-col gap-2 border-t border-[color-mix(in_srgb,var(--ink)_20%,transparent)] pt-4">
          {item.subtasks.map((subtask, i) => (
            <li key={i} className="flex items-start gap-3 text-[15px] leading-snug">
              <span className="mt-[3px] size-4 shrink-0 rounded-[5px] border border-hairline-strong bg-card" />
              {subtask}
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

function TaskRow({ index, item, edit }: { index: number; item: Item; edit?: Edit }) {
  return (
    <li className="group flex items-center gap-4 rounded-xl border border-hairline bg-card px-4 py-3.5 shadow-elev-1">
      {item.done !== undefined ? (
        <DoneMark done={item.done} />
      ) : (
        <span
          data-numeric
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ink)_14%,transparent)] text-xs font-bold text-(--ink)"
        >
          {index + 1}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'truncate text-[15px] font-semibold',
            item.done && 'text-muted-foreground line-through',
          )}
        >
          {item.title}
        </p>
        <Meta item={item} />
      </div>
      {edit && <ItemMenu edit={edit} />}
    </li>
  )
}

function HabitTile({ item, edit }: { item: Item; edit?: Edit }) {
  return (
    <li className="group relative flex min-h-24 flex-col justify-between gap-3 rounded-xl border border-[color-mix(in_srgb,var(--ink)_25%,var(--border))] bg-[color-mix(in_srgb,var(--ink)_7%,var(--card))] p-4">
      <div className="flex items-start gap-2">
        <p
          className={cn(
            'min-w-0 flex-1 text-[15px] leading-snug font-semibold',
            item.done && 'text-muted-foreground line-through',
          )}
        >
          {item.title}
        </p>
        {edit && <ItemMenu edit={edit} />}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {item.done !== undefined && <DoneMark done={item.done} small />}
        {item.meta}
      </p>
    </li>
  )
}

function Meta({ item }: { item: Item }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        {item.priorityInk && (
          <span className="size-2 rounded-full" style={{ background: item.priorityInk }} />
        )}
        {item.meta}
      </span>
      {item.note !== undefined && (
        <span className="inline-flex items-center gap-1">
          <NotebookPen className="size-3" />
          {item.note === 'Notes' ? 'From Notes' : item.note}
        </span>
      )}
    </p>
  )
}

function DoneMark({ done, large, small }: { done: boolean; large?: boolean; small?: boolean }) {
  return (
    <span
      aria-label={done ? 'Done' : 'Not done yet'}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full border-2',
        large ? 'mt-1.5 size-6' : small ? 'size-4' : 'size-7',
        done ? 'border-(--ink) bg-(--ink) text-white' : 'border-hairline-strong',
      )}
    >
      {done && <Check className={small ? 'size-2.5' : 'size-3.5'} strokeWidth={3} />}
    </span>
  )
}

function OpenSlot({
  label,
  onAdd,
  index,
  big,
  tall,
}: {
  label: string
  onAdd?: () => void
  index?: number
  big?: boolean
  tall?: boolean
}) {
  const content = (
    <>
      {index !== undefined && (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-hairline-strong text-xs text-muted-foreground">
          {index + 1}
        </span>
      )}
      {onAdd && <Plus className="size-4 shrink-0" />}
      <span className="truncate">{label}</span>
    </>
  )
  const className = cn(
    'flex w-full items-center gap-3 rounded-xl border border-dashed border-hairline-strong px-4 text-left text-sm text-muted-foreground',
    big ? 'min-h-28 justify-center' : tall ? 'min-h-24 justify-center' : 'min-h-[58px]',
  )
  return onAdd ? (
    <button
      type="button"
      onClick={onAdd}
      className={cn(
        className,
        'transition-colors hover:border-(--ink) hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--ink)',
      )}
    >
      {content}
    </button>
  ) : (
    <div className={cn(className, 'opacity-60')}>{content}</div>
  )
}

/** Every way to change one entry, behind a single button. */
function ItemMenu({ edit }: { edit: Edit }) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {edit.swap && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground opacity-100 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100"
          aria-label="Swap for the next best"
          title="Swap for the next best"
          onClick={edit.swap}
        >
          <Shuffle className="size-4" />
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label="Change this entry"
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem disabled={!edit.swap} onSelect={edit.swap}>
            <Shuffle /> Swap for the next best
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={edit.choose}>
            <Search /> Choose another…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!edit.up} onSelect={edit.up}>
            <ArrowUp /> Move up
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!edit.down} onSelect={edit.down}>
            <ArrowDown /> Move down
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={edit.remove}>
            <X /> Remove from the plan
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
