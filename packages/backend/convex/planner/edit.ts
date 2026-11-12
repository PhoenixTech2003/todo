import { differenceInCalendarDays, parse } from 'date-fns'
import { SLOT_SIZE, eligible, fitsPlan } from './rank'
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

/** A task or subtask still in Notes, which moves into To-do when planned. */
export const fromNotes = (key: string) =>
  key.startsWith('note:') || key.startsWith('notesub:')

/**
 * What may fill a slot, best first; taken items are left out. Notes' tasks
 * picked for an accepted plan go through `planner.actions.updateAccepted`.
 */
export function options(plan: Draft, slot: Slot): Array<string> {
  const taken = new Set(used(plan))
  if (slot === 'rest')
    // Focus habits first, then the rest in the order they were made.
    return [...plan.habits]
      .sort((a, b) => Number(b.focus) - Number(a.focus))
      .map((h) => h.id)
      .filter((id) => !taken.has(id))
  // Deep work prefers high priority but may take any task when chosen. A
  // subtask may join beside its task: chosen by hand, it is the step to do.
  return [
    ...new Set(
      [...eligible(plan.candidates, slot), ...plan.candidates].map((c) => c.key),
    ),
  ].filter((key) => !taken.has(key))
}

export function replaceAt(plan: Slots, slot: Slot, index: number, key: string): Slots {
  const next = slotsOf(plan)
  next[slot] = [...plan[slot]]
  if (index >= next[slot].length) next[slot].push(key)
  else next[slot][index] = key
  return next
}

/**
 * Swaps an item for the next best one the plan does not use yet, never a
 * task beside its own subtask. An accepted plan swaps among To-do's tasks;
 * Notes' are picked by hand.
 */
export function swapAt(plan: Draft, slot: Slot, index: number): Slots | null {
  const taken = new Set(used(plan))
  const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
  const next = options(plan, slot).find(
    (key) =>
      (plan.status !== 'accepted' || !fromNotes(key)) &&
      (slot === 'rest' || fitsPlan(byKey.get(key)!, taken, plan.candidates)),
  )
  return next ? replaceAt(plan, slot, index, next) : null
}

/** The notes among `keys` that have no To-do list yet, by ID and title. */
export function unlinkedNotes(plan: Draft, keys: Array<string>) {
  const wanted = new Set(keys)
  const notes = new Map<string, string>()
  for (const c of plan.candidates)
    if (wanted.has(c.key) && fromNotes(c.key) && c.note && !c.note.listId)
      notes.set(c.note.noteId, c.note.noteTitle)
  return [...notes].map(([noteId, title]) => ({ noteId, title }))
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
