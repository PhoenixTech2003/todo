import { createFileRoute } from '@tanstack/react-router'
import { HabitPage } from '@/components/app/habits/habit-page'

export const Route = createFileRoute('/(app)/habits/$habitId')({
  component: RouteComponent,
})

function RouteComponent() {
  const { habitId } = Route.useParams()
  return <HabitPage key={habitId} habitId={habitId} />
}
