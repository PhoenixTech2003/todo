import { createFileRoute } from '@tanstack/react-router'
import { WrappedPage } from '@/components/app/wrapped/wrapped-page'

export const Route = createFileRoute('/(app)/wrapped/')({
  /** `id` opens that wrap's story straight away. */
  validateSearch: (search: Record<string, unknown>): { id?: string } =>
    typeof search.id === 'string' ? { id: search.id } : {},
  component: WrappedPage,
})
