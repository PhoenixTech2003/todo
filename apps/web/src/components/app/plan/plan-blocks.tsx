import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useAction } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { format, parseISO } from 'date-fns'
import { isPastDue } from '@todo/backend/convex/todos/due'
import { bySubtaskOrder } from '@todo/backend/convex/todos/order'
import {
  ArrowDown,
  ArrowUp,
  Check,
  CornerDownRight,
  FolderOpen,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Search,
  Shuffle,
  Timer,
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
import type { Todo } from '@/types/global'
import { useStartFocus } from '@/components/app/focus/start-focus'
import { EntrySlip } from '@/components/app/todos/entry-slip'
import { CreateTodoForm } from '@/components/app/todos/create-todo-form'
import { PRIORITY_SPINE } from '@/components/app/todos/entry-fields'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { gutterInk, gutterTime } from '@/lib/todo-time'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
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
  title: string
  /** For the day bar, where there is little room. */
  short: string
  ink: string
}> = [
  {
    slot: 'deep',
    title: 'First 3 hours',
    short: 'First 3 hours',
    ink: 'var(--primary)',
  },
  {
    slot: 'important',
    title: '3 important but urgent tasks',
    short: 'Important but urgent',
    ink: 'var(--chart-4)',
  },
  {
    slot: 'rest',
    title: '3 maintenance tasks',
    short: 'Maintenance',
    ink: 'var(--chart-3)',
  },
]

type Item = {
  key: string
  title: string
  meta: string
  note?: string
  /** `Workspace › List` the task is filed in. */
  location?: string
  priorityInk?: string
  /** Its subtasks as the draft saw them, for a task To-do can't show live. */
  subtasks?: Array<SubRow>
  done?: boolean
  /** The todo, subtask or habit an accepted plan's entry stands for. */
  todoId?: string
  subTaskId?: string
  habitId?: string
  /** A subtask's task, by title. */
  parent?: string
}

/** A subtask as the plan shows it, live from To-do or from the draft. */
type SubRow = {
  key: string
  title: string
  priority?: Doc<'subTasks'>['priority']
  dueDate?: string
  dueTime?: string
  completed: boolean
  /** Set when it can be ticked off here. */
  subTaskId?: string
}

const PRIORITY_LABEL = { high: 'High', medium: 'Medium', low: 'Low' } as const

type Edit = {
  swap?: () => void
  choose: () => void
  up?: () => void
  down?: () => void
  remove: () => void
}

/**
 * A 3-3-3 day: a bar of nine segments to read it at a glance, then each
 * block on a timeline: the first 3 hours' task, 3 important but urgent
 * tasks and 3 maintenance tasks, all on the same numbered card.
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
  const [choosing, setChoosing] = useState<{
    slot: Slot
    index: number
  } | null>(null)
  const refreshNotes = useAction(api.planner.actions.refreshNotes)
  // Brings in what was brainstormed since the draft, when the plan opens and
  // again each time a task is chosen.
  const choosingTask = !!choosing && choosing.slot !== 'rest'
  useEffect(() => {
    if (editable && plan.status !== 'denied')
      void refreshNotes({ planId: plan._id }).catch(() => {})
  }, [plan._id, plan.status, editable, choosingTask, refreshNotes])
  const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
  const habits = new Map(plan.habits.map((h) => [h.id, h]))
  const change = (slots: Slots | null) => slots && onChange?.(slots)
  /** The slot the create task slip was opened for. */
  const [creating, setCreating] = useState<{ slot: Slot; index: number }>()
  /** A todo made for a slot, put there once it syncs and the plan offers it. */
  const [made, setMade] = useState<{ slot: Slot; index: number; key: string }>()
  useEffect(() => {
    if (!made || !plan.candidates.some((c) => c.key === made.key)) return
    setMade(undefined)
    change(replaceAt(plan, made.slot, made.index, made.key))
    // The plan is what changes; `change` reads it afresh each render.
  }, [made, plan])

  const itemsOf = (slot: Slot): Array<Item> =>
    plan[slot].map((key) => {
      if (slot === 'rest') {
        const habit = habits.get(key)
        return {
          key,
          title: habit?.title ?? 'A removed habit',
          meta: habit?.focus ? 'Focus habit' : 'Habit',
          done: done?.[key],
          habitId: habit ? key : undefined,
        }
      }
      const c = byKey.get(key)
      return {
        key,
        title: c?.title ?? 'A removed task',
        meta: c ? reason(c, plan.date) : '',
        note: c?.note ? c.note.noteTitle || 'Notes' : undefined,
        location: c?.location ?? (c?.note ? 'No list yet' : undefined),
        priorityInk: c ? PRIORITY_SPINE[c.priority] : undefined,
        subtasks: plan.candidates
          .filter((s) => s.parent?.key === key)
          .map((s) => ({
            key: s.key,
            title: s.title,
            priority: s.priority,
            dueDate: s.dueDate,
            completed: false,
          }))
          .sort(bySubtaskOrder),
        done:
          c?.todoId || c?.subTaskId
            ? done?.[(c.todoId ?? c.subTaskId)!]
            : undefined,
        todoId: c?.todoId,
        subTaskId: c?.subTaskId,
        parent: c?.parent?.title,
      }
    })

  const editFor = (
    slot: Slot,
    index: number,
    count: number,
  ): Edit | undefined =>
    editable
      ? {
          swap: swapAt(plan, slot, index)
            ? () => change(swapAt(plan, slot, index))
            : undefined,
          choose: () => setChoosing({ slot, index }),
          up:
            index > 0
              ? () => change(move(plan, slot, index, index - 1))
              : undefined,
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

  // A day under way: its entries tick off and open like the todos they are.
  const day = done ? plan.date : undefined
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
            <ol>
              <EntryCard
                index={0}
                item={deep[0]}
                edit={editFor('deep', 0, 1)}
                day={day}
              />
            </ol>
          ) : (
            <OpenSlot
              index={0}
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
                <EntryCard
                  key={item.key}
                  index={index}
                  item={item}
                  edit={editFor('important', index, important.length)}
                  day={day}
                />
              ) : (
                <li key={`open-${index}`}>
                  <OpenSlot
                    index={index}
                    label={index === important.length ? 'Open slot' : ''}
                    onAdd={
                      index === important.length ? add('important') : undefined
                    }
                  />
                </li>
              )
            })}
          </ol>
        </Block>

        <Block block={BLOCKS[2]}>
          <ol className="flex flex-col gap-2">
            {Array.from({ length: SLOT_SIZE.rest }, (_, index) => {
              const item = rest.at(index)
              return item ? (
                <EntryCard
                  key={item.key}
                  index={index}
                  item={item}
                  edit={editFor('rest', index, rest.length)}
                  day={day}
                />
              ) : (
                <li key={`open-${index}`}>
                  <OpenSlot
                    index={index}
                    label={
                      index === rest.length
                        ? plan.habits.length
                          ? 'Add a habit'
                          : 'No habits yet'
                        : ''
                    }
                    onAdd={index === rest.length ? add('rest') : undefined}
                  />
                </li>
              )
            })}
          </ol>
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
          onCreate={() => {
            setCreating(choosing)
            setChoosing(null)
          }}
        />
      )}
      {creating && (
        <EntrySlip
          open
          onOpenChange={(open) => !open && setCreating(undefined)}
          label="New entry"
          destination={format(parseISO(plan.date), 'EEE d MMM')}
          description="Write a todo for this slot. It joins the plan once it syncs."
        >
          <CreateTodoForm
            defaultDue={parseISO(plan.date)}
            chooseList
            setCreateDialogIsOpen={(open) => !open && setCreating(undefined)}
            onCreated={(todoId) =>
              setMade({ ...creating, key: `todo:${todoId}` })
            }
          />
        </EntrySlip>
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
      <div
        className="flex gap-2"
        role="img"
        aria-label={`${total} of 7 slots planned`}
      >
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
            {block.short}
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
    <li
      className="relative pl-8"
      style={{ '--ink': block.ink } as CSSProperties}
    >
      <span
        aria-hidden="true"
        className="absolute top-1 left-0 size-[15px] rounded-full border-[3px] border-background bg-(--ink) shadow-[0_0_0_1px_var(--ink)]"
      />
      <header className="mb-3 flex items-baseline gap-3">
        <h4 className="text-lg font-bold tracking-tight">{block.title}</h4>
      </header>
      {children}
    </li>
  )
}

/** Every entry in every block: the same card, numbered within its block. */
function EntryCard({
  index,
  item,
  edit,
  day,
}: {
  index: number
  item: Item
  edit?: Edit
  /** The accepted plan's date: the entry can then be ticked off and opened. */
  day?: string
}) {
  const subTask = useLocalQuery('getSubTask', {
    subTaskId: item.subTaskId ?? '',
  })
  // A planned subtask opens as part of its todo, and is focused on itself.
  const parentTodo = useLocalQuery('getTodo', {
    todoId: item.todoId ?? subTask?.todoId ?? '',
  })
  const todo = item.subTaskId ? null : parentTodo
  const { subtasks: live } = useLocalQuery('GetAllSubtasks', {
    todoId: todo?._id ?? '',
  })
  // A task in To-do shows its subtasks as they are now; one from Notes, as
  // the draft saw them.
  const subtasks: Array<SubRow> = todo
    ? live.map((s) => ({
        key: s._id,
        title: s.title,
        priority: s.priority,
        dueDate: s.dueDate,
        dueTime: s.dueTime,
        completed: s.completed,
        subTaskId: s._id,
      }))
    : (item.subtasks ?? [])
  const toggleTodo = useLocalMutation('toggleTodoStatus')
  const toggleSubTask = useLocalMutation('toggleSubTask')
  const toggleHabit = useLocalMutation('toggleHabitCompletion')
  const startFocus = useStartFocus()
  const focusable = subTask ?? todo
  const tick = () => {
    if (!day || item.done === undefined) return
    if (item.habitId)
      void toggleHabit({
        habitId: item.habitId,
        date: day,
        completed: !item.done,
      })
    else if (subTask)
      void toggleSubTask({ subTaskId: subTask._id, completed: !item.done })
    else if (todo)
      void toggleTodo({ todoId: todo._id, status: nextStatus(todo) })
  }
  const tickable =
    !!day && item.done !== undefined && (!!item.habitId || !!todo || !!subTask)

  return (
    <li className="group rounded-xl border border-hairline bg-card px-4 py-3.5 shadow-elev-1">
      <div className="flex items-center gap-4">
        {item.done !== undefined ? (
          tickable ? (
            <button
              type="button"
              onClick={tick}
              aria-pressed={item.done}
              aria-label={`Mark ${item.title} ${item.done ? 'not done' : 'done'}`}
              className="rounded-full transition-transform active:scale-95"
            >
              <DoneMark done={item.done} />
            </button>
          ) : (
            <DoneMark done={item.done} />
          )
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
            {day && subTask && parentTodo ? (
              <TodoLink todo={parentTodo} className="hover:underline">
                {subTask.title}
              </TodoLink>
            ) : day && todo ? (
              <TodoLink todo={todo} className="hover:underline">
                {todo.title}
              </TodoLink>
            ) : day && item.habitId ? (
              <Link
                to="/habits/$habitId"
                params={{ habitId: item.habitId }}
                className="hover:underline"
              >
                {item.title}
              </Link>
            ) : (
              (subTask?.title ?? todo?.title ?? item.title)
            )}
          </p>
          <Meta item={item} />
        </div>
        {day && focusable && !item.done && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-primary"
            aria-label={`Focus on ${focusable.title}`}
            title="Start a pomodoro"
            onClick={() =>
              startFocus({ id: focusable._id, title: focusable.title })
            }
          >
            <Timer className="size-4" />
          </Button>
        )}
        {edit && <ItemMenu edit={edit} />}
      </div>
      <PlanSubtasks rows={subtasks} />
    </li>
  )
}

/** Unticking puts a todo back where its due date says it belongs. */
function nextStatus(todo: Todo): Todo['status'] {
  if (todo.status !== 'completed') return 'completed'
  return isPastDue({
    dueDate: todo.dueDate,
    dueTime: todo.dueTime,
    timeZone: todo.timeZone ?? undefined,
  })
    ? 'overdue'
    : 'pending'
}

/** The todo's own page. */
function TodoLink({
  todo,
  className,
  children,
}: {
  todo: Todo
  className?: string
  children: ReactNode
}) {
  return (
    <Link
      to="/todos/$todoId"
      params={{ todoId: todo._id }}
      className={className}
    >
      {children}
    </Link>
  )
}

/**
 * A task's subtasks, in the order subtasks keep everywhere: open first, then
 * by priority and due date. Each carries its priority stroke and label and
 * the gutter of time its todo keeps; those in To-do tick off right here.
 */
function PlanSubtasks({ rows }: { rows: Array<SubRow> }) {
  const toggle = useLocalMutation('toggleSubTask')
  if (!rows.length) return null
  const finished = rows.filter((row) => row.completed).length
  return (
    <div className="mt-3 ml-11 border-t border-hairline pt-3">
      <div className="mb-1.5 flex items-center gap-3">
        <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          Subtasks
        </span>
        <span
          aria-hidden="true"
          className="h-1 max-w-24 flex-1 overflow-hidden rounded-full bg-surface-sunken"
        >
          <span
            className="block h-full rounded-full bg-(--ink) transition-[width] duration-[var(--dur-3)]"
            style={{ width: `${(finished / rows.length) * 100}%` }}
          />
        </span>
        <span data-numeric className="text-[11px] text-muted-foreground">
          {finished} of {rows.length} done
        </span>
      </div>
      <ul className="flex flex-col">
        {[...rows].sort(bySubtaskOrder).map((row) => {
          const due = gutterTime(row.dueDate, row.dueTime)
          const priority =
            row.priority && row.priority !== 'none' ? row.priority : undefined
          const subTaskId = row.subTaskId
          return (
            <li
              key={row.key}
              className="-mx-2 flex items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-accent/40"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 h-4 w-[3px] shrink-0 rounded-full',
                  row.completed && 'opacity-30',
                )}
                style={{
                  background: priority ? PRIORITY_SPINE[priority] : 'transparent',
                }}
              />
              {subTaskId ? (
                <Checkbox
                  className="mt-0.5"
                  checked={row.completed}
                  aria-label={`Mark ${row.title} ${row.completed ? 'not done' : 'done'}`}
                  onCheckedChange={(checked) =>
                    void toggle({ subTaskId, completed: checked === true })
                  }
                />
              ) : (
                // A ring, not a box: a Notes task's subtasks tick off once
                // it is in To-do.
                <span className="mt-0.5 size-4 shrink-0 rounded-full border border-dashed border-hairline-strong" />
              )}
              <span
                className={cn(
                  'min-w-0 flex-1 text-[13px] leading-5',
                  row.completed &&
                    'text-muted-foreground line-through decoration-muted-foreground/50',
                )}
              >
                {row.title}
              </span>
              {priority && (
                <span
                  className={cn(
                    'mt-0.5 shrink-0 rounded px-1.5 text-[10px] leading-4 font-semibold',
                    row.completed && 'opacity-40',
                  )}
                  style={{
                    color: PRIORITY_SPINE[priority],
                    background: `color-mix(in srgb, ${PRIORITY_SPINE[priority]} 12%, transparent)`,
                  }}
                >
                  {PRIORITY_LABEL[priority]}
                </span>
              )}
              <span
                data-numeric
                title={due.long}
                className={cn(
                  'w-12 shrink-0 text-right font-mono text-[11px] leading-5 font-semibold',
                  row.completed ? 'text-muted-foreground/40' : gutterInk[due.tone],
                )}
              >
                {due.short}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Meta({ item }: { item: Item }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        {item.priorityInk && (
          <span
            className="size-2 rounded-full"
            style={{ background: item.priorityInk }}
          />
        )}
        {item.meta}
      </span>
      {item.parent && (
        <span className="inline-flex min-w-0 items-center gap-1">
          <CornerDownRight className="size-3 shrink-0" />
          <span className="truncate">{item.parent}</span>
        </span>
      )}
      {item.location && (
        <span className="inline-flex min-w-0 items-center gap-1">
          <FolderOpen className="size-3 shrink-0" />
          <span className="truncate">{item.location}</span>
        </span>
      )}
      {item.note !== undefined && (
        <span className="inline-flex items-center gap-1">
          <NotebookPen className="size-3" />
          {item.note === 'Notes' ? 'From Notes' : item.note}
        </span>
      )}
    </p>
  )
}

function DoneMark({ done }: { done: boolean }) {
  return (
    <span
      aria-label={done ? 'Done' : 'Not done yet'}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full border-2',
        'size-7',
        done
          ? 'border-(--ink) bg-(--ink) text-white'
          : 'border-hairline-strong',
      )}
    >
      {done && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  )
}

function OpenSlot({
  label,
  onAdd,
  index,
}: {
  label: string
  onAdd?: () => void
  index: number
}) {
  const content = (
    <>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-hairline-strong text-xs text-muted-foreground">
        {index + 1}
      </span>
      {onAdd && <Plus className="size-4 shrink-0" />}
      <span className="truncate">{label}</span>
    </>
  )
  const className = cn(
    'flex min-h-[62px] w-full items-center gap-3 rounded-xl border border-dashed border-hairline-strong px-4 text-left text-sm text-muted-foreground',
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
