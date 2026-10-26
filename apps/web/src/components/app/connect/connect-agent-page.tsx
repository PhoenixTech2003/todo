import { AgentConnections } from './agent-connections'
import { AgentRequest } from './agent-request'

/**
 * Where AI agents send the user to approve them (`?request=`), and otherwise
 * where they connect and disconnect agents. See packages/backend/convex/mcp.ts.
 */
export function ConnectAgentPage({
  request,
  onRequest,
}: {
  request?: string
  onRequest: (requestId: string) => void
}) {
  // Approving must not happen inside another site's frame.
  const framed = typeof window !== 'undefined' && window.top !== window.self
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 p-4 py-10 sm:p-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {request ? 'Connect an AI agent' : 'AI agents'}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {request
            ? 'An agent is asking to use your To-do account.'
            : 'Let Claude, ChatGPT, Cursor or Claude Code read and run your tasks, habits and plans.'}
        </p>
      </div>
      {framed ? (
        <p role="alert" className="text-sm text-destructive">
          Open this page in its own tab to continue.
        </p>
      ) : request ? (
        <AgentRequest key={request} requestId={request} />
      ) : (
        <AgentConnections onRequest={onRequest} />
      )}
    </div>
  )
}
