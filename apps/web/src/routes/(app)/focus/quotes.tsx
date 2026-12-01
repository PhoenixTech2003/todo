import { createFileRoute } from '@tanstack/react-router'
import { QuotesPage } from '@/components/app/focus/quotes-page'

export const Route = createFileRoute('/(app)/focus/quotes')({
  component: QuotesPage,
})
