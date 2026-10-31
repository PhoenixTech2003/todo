import { createFileRoute } from '@tanstack/react-router'
import { FocusPage } from '@/components/app/focus/focus-page'

export const Route = createFileRoute('/(app)/focus/')({
  component: FocusPage,
})
