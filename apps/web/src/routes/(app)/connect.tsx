import { createFileRoute } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { z } from 'zod'
import { ConnectMoneyPage } from '@/components/app/connect/connect-money-page'
import { ConnectNotesPage } from '@/components/app/connect/connect-notes-page'

const connectSearch = z.object({
  state: z.string().optional(),
  /** Which app is asking: Notes unless it says Money. */
  app: z.enum(['notes', 'money']).optional(),
})

export const Route = createFileRoute('/(app)/connect')({
  validateSearch: zodValidator(connectSearch),
  component: function Connect() {
    const { state, app } = Route.useSearch()
    return app === 'money' ? (
      <ConnectMoneyPage state={state} />
    ) : (
      <ConnectNotesPage state={state} />
    )
  },
})
