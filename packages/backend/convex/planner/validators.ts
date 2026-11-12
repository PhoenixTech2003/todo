import { v } from 'convex/values'
import type { Infer } from 'convex/values'

export const priorityValidator = v.union(
  v.literal('high'),
  v.literal('medium'),
  v.literal('low'),
  v.literal('none'),
)

export const planStatusValidator = v.union(
  v.literal('draft'),
  v.literal('accepted'),
  v.literal('denied'),
)

/** A brainstorming note in Notes that a candidate came from. */
export const noteSourceValidator = v.object({
  noteId: v.string(),
  entryId: v.string(),
  noteTitle: v.string(),
  /** The To-do list the note sends its tasks to, once it has one. */
  listId: v.optional(v.string()),
  listTitle: v.optional(v.string()),
})

/** A task the plan can use, as it stood when the draft was made. */
export const candidateValidator = v.object({
  /**
   * `todo:<local id>`, `sub:<local id>` for a subtask, `note:<note id>:<entry
   * id>`, or `notesub:<note id>:<task entry id>:<subtask entry id>`.
   */
  key: v.string(),
  title: v.string(),
  priority: priorityValidator,
  dueDate: v.optional(v.string()),
  /** For the oldest-first tie-break. */
  createdAt: v.number(),
  subtasks: v.array(v.string()),
  /** The todo's local ID, once the task lives in To-do. */
  todoId: v.optional(v.string()),
  /** The subtask's local ID, once a subtask lives in To-do. */
  subTaskId: v.optional(v.string()),
  /** Set on a subtask: the task it belongs to, as a candidate key. */
  parent: v.optional(v.object({ key: v.string(), title: v.string() })),
  /** Where the task is filed: `Workspace › List`, or `Inbox`. */
  location: v.optional(v.string()),
  note: v.optional(noteSourceValidator),
})

export const habitOptionValidator = v.object({
  id: v.string(),
  title: v.string(),
  focus: v.boolean(),
})

export type Candidate = Infer<typeof candidateValidator>
export type HabitOption = Infer<typeof habitOptionValidator>
export type Priority = Infer<typeof priorityValidator>
export type PlanStatus = Infer<typeof planStatusValidator>
