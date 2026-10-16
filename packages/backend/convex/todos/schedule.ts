import { fromZonedTime } from 'date-fns-tz'
import { internal } from '../_generated/api'
import { scheduleTodoReminder } from '../notifications/reminders'
import type { Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'

/**
 * Replaces a saved todo's pending jobs: the overdue flip a minute after it
 * falls due, and its push reminders.
 */
export async function scheduleTodo(ctx: MutationCtx, todoId: Id<'todos'>) {
  const todo = await ctx.db.get(todoId)
  if (!todo) return
  if (todo.markAsOverdueScheudledFunctionId) {
    const job = await ctx.db.system.get(todo.markAsOverdueScheudledFunctionId)
    if (job?.state.kind === 'pending')
      await ctx.scheduler.cancel(todo.markAsOverdueScheudledFunctionId)
  }
  let scheduled
  if (
    !todo.deleted &&
    todo.status === 'pending' &&
    todo.dueDate &&
    todo.dueTime &&
    todo.timeZone
  ) {
    const time =
      fromZonedTime(`${todo.dueDate}T${todo.dueTime}`, todo.timeZone).getTime() +
      60_000
    if (Number.isFinite(time))
      scheduled = await ctx.scheduler.runAt(
        Math.max(Date.now(), time),
        internal.todos.mutations.ToggleTodoStatusOverdue,
        { todoId: todo._id },
      )
  }
  await ctx.db.patch(todo._id, { markAsOverdueScheudledFunctionId: scheduled })
  const saved = await ctx.db.get(todo._id)
  if (saved) await scheduleTodoReminder(ctx, saved)
}
