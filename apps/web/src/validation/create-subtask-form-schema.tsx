import { z } from 'zod'

/**
 * A subtask is written on the same slip a todo is: it gets a title, a note
 * and a date of its own. Its priority is kept beside the form; it has no
 * recurrence — that belongs to the entry it hangs under.
 */
export const createSubtaskFormSchema = z.object({
  title: z.string().min(1, { error: 'A subtask needs a title.' }),
  description: z.string().min(1).optional(),
  dueDate: z.date().optional(),
  /** `HH:mm`; none means it is due any time that day. */
  dueTime: z.string().optional(),
})
