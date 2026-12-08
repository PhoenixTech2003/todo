import { internal } from '../_generated/api'
import { scheduleTodoReminder } from '../notifications/reminders'
import { dueDeadline } from './due'
import type { Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'

/**
 * Replaces a saved todo's pending jobs: the overdue flip once it falls due
 * (a minute after its time, or at the end of its day), and its push reminders.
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
  // A day without a time falls overdue when the next day begins.
  const deadline =
    !todo.deleted && todo.status === 'pending' && todo.timeZone
      ? dueDeadline(todo)
      : undefined
  if (deadline !== undefined)
    scheduled = await ctx.scheduler.runAt(
      Math.max(Date.now(), deadline),
      internal.todos.mutations.ToggleTodoStatusOverdue,
      { todoId: todo._id },
    )
  await ctx.db.patch(todo._id, { markAsOverdueScheudledFunctionId: scheduled })
  const saved = await ctx.db.get(todo._id)
  if (saved) await scheduleTodoReminder(ctx, saved)
}
