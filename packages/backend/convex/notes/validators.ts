import { v } from 'convex/values'
import { priorityValidator } from '../planner/validators'

/** A brainstorming task in Notes, as the calendar shows it. */
export const noteCalendarTaskValidator = v.object({
  noteId: v.string(),
  noteTitle: v.string(),
  entryId: v.string(),
  title: v.string(),
  dueDate: v.string(),
  dueTime: v.string(),
  /** Missing from snapshots a Notes deployment sent before it carried priority. */
  priority: v.optional(priorityValidator),
  /** Set on a subtask: the task it belongs to. */
  parentEntryId: v.optional(v.string()),
  parentTitle: v.optional(v.string()),
})

/** A brainstorming task not yet in To-do, for the page of the list its note sends to. */
export const noteListTaskValidator = v.object({
  noteId: v.string(),
  noteTitle: v.string(),
  listId: v.string(),
  entryId: v.string(),
  title: v.string(),
  dueDate: v.string(),
  dueTime: v.string(),
  priority: priorityValidator,
  completed: v.boolean(),
  /** How many subtasks it has. */
  subtasks: v.number(),
})
