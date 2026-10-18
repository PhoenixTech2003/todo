import { differenceInCalendarDays, parse } from 'date-fns'
import { SLOT_SIZE, eligible } from './rank'
import type { Slot } from './rank'
import type { Candidate, HabitOption, PlanStatus } from './validators'

/**
 * Edits to a plan, shared by the web and mobile plan screens. Each returns
 * the whole set of slots, which `planner.mutations.updateSlots` saves.
 */

export type Slots = Record<Slot, Array<string>>
type Draft = Slots & {
  status?: PlanStatus
  candidates: Array<Candidate>
  habits: Array<HabitOption>
}

export const slotsOf = (plan: Slots): Slots => ({
  deep: plan.deep,
  important: plan.important,
  rest: plan.rest,
})

const used = (plan: Slots) => [...plan.deep, ...plan.important, ...plan.rest]

/**
 * What may fill a slot, best first; taken items are left out. An accepted
 * plan only takes tasks already in To-do: Notes' tasks move over on accept.
 */
export function options(plan: Draft, slot: Slot): Array<string> {
  const taken = new Set(used(plan))
  if (plan.status === 'accepted')
    for (const c of plan.candidates) if (c.key.startsWith('note:')) taken.add(c.key)
  const keys =
    slot === 'rest'
      ? // Focus habits first, then the rest in the order they were made.
        [...plan.habits]
          .sort((a, b) => Number(b.focus) - Number(a.focus))
          .map((h) => h.id)
      : // Deep work prefers high priority but may take any task when chosen.
        [...eligible(plan.candidates, slot), ...plan.candidates].map((c) => c.key)
  return [...new Set(keys)].filter((key) => !taken.has(key))
}

export function replaceAt(plan: Slots, slot: Slot, index: number, key: string): Slots {
  const next = slotsOf(plan)
  next[slot] = [...plan[slot]]
  if (index >= next[slot].length) next[slot].push(key)
  else next[slot][index] = key
  return next
}

/** Swaps an item for the next best one the plan does not use yet. */
export function swapAt(plan: Draft, slot: Slot, index: number): Slots | null {
  const [next] = options(plan, slot)
  return next ? replaceAt(plan, slot, index, next) : null
}

export function removeAt(plan: Slots, slot: Slot, index: number): Slots {
  return { ...slotsOf(plan), [slot]: plan[slot].filter((_, i) => i !== index) }
}

export function move(plan: Slots, slot: Slot, from: number, to: number): Slots {
  const items = [...plan[slot]]
  if (to < 0 || to >= items.length) return slotsOf(plan)
  const [item] = items.splice(from, 1)
  items.splice(to, 0, item)
  return { ...slotsOf(plan), [slot]: items }
}

export const hasRoom = (plan: Slots, slot: Slot) =>
  plan[slot].length < SLOT_SIZE[slot]

const PRIORITY_LABEL = { high: 'High', medium: 'Medium', low: 'Low', none: 'No priority' }

/** Why a task ranks where it does, in the words of the ranking rule. */
export function reason(candidate: Candidate, day: string) {
  const priority = PRIORITY_LABEL[candidate.priority]
  if (!candidate.dueDate) return `${priority}, no due date`
  const days = differenceInCalendarDays(
    parse(candidate.dueDate, 'yyyy-MM-dd', new Date(2000, 0, 1)),
    parse(day, 'yyyy-MM-dd', new Date(2000, 0, 1)),
  )
  const when =
    days < 0 ? `overdue by ${-days}d` : days === 0 ? 'due that day' : `due in ${days}d`
  return `${priority}, ${when}`
}
