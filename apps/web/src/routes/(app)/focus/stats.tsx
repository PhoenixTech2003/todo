import { createFileRoute } from '@tanstack/react-router'
import { FocusStatsPage } from '@/components/app/focus/focus-stats-page'

export const Route = createFileRoute('/(app)/focus/stats')({
  component: FocusStatsPage,
})
