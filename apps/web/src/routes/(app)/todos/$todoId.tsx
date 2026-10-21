import { createFileRoute } from '@tanstack/react-router'
import { TodoPage } from '@/components/app/todos/todo-page'

export const Route = createFileRoute('/(app)/todos/$todoId')({
  component: RouteComponent,
})

function RouteComponent() {
  const { todoId } = Route.useParams()
  return <TodoPage key={todoId} todoId={todoId} />
}
