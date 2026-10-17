import { v } from 'convex/values'

/** A brainstorming task in Notes, as the calendar shows it. */
export const noteCalendarTaskValidator = v.object({
  noteId: v.string(),
  noteTitle: v.string(),
  entryId: v.string(),
  title: v.string(),
  dueDate: v.string(),
  dueTime: v.string(),
})
