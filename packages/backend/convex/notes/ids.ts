/** Todos transferred from a brainstorming note have local IDs that start with this. */
export const NOTE_ID_PREFIX = 'notes:'

/**
 * Whether a todo came from a brainstorming note. A recurring todo's later
 * occurrences carry the first one's ID as their `seriesId`.
 */
export const isFromNotes = (todo: { _id: string; seriesId?: string }) =>
  todo._id.startsWith(NOTE_ID_PREFIX) ||
  !!todo.seriesId?.startsWith(NOTE_ID_PREFIX)
