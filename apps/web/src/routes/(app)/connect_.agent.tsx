import { createFileRoute } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { z } from 'zod'
import { ConnectAgentPage } from '@/components/app/connect/connect-agent-page'

const agentSearch = z.object({
  /** An agent's pending request, from the MCP server's sign-in. */
  request: z.string().optional(),
})

export const Route = createFileRoute('/(app)/connect_/agent')({
  validateSearch: zodValidator(agentSearch),
  component: function ConnectAgent() {
    const { request } = Route.useSearch()
    const navigate = Route.useNavigate()
    return (
      <ConnectAgentPage
        request={request}
        onRequest={(id) => void navigate({ search: { request: id } })}
      />
    )
  },
})
