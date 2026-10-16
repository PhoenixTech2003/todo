import { createFileRoute } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { z } from 'zod'
import { ConnectNotesPage } from '@/components/app/connect/connect-notes-page'

const connectSearch = z.object({ state: z.string().optional() })

export const Route = createFileRoute('/(app)/connect')({
  validateSearch: zodValidator(connectSearch),
  component: function Connect() {
    const { state } = Route.useSearch()
    return <ConnectNotesPage state={state} />
  },
})
