import { createFileRoute } from '@tanstack/react-router'
import { PlanPage } from '@/components/app/plan/plan-page'

export const Route = createFileRoute('/(app)/plan/')({
  component: PlanPage,
})
