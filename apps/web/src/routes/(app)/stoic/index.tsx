import { createFileRoute } from '@tanstack/react-router'
import { StoicPage } from '@/components/app/stoic/stoic-page'

export const Route = createFileRoute('/(app)/stoic/')({
  component: StoicPage,
})
