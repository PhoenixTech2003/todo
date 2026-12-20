import { useState } from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import { Copy, KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@todo/backend/convex/_generated/api'
import type { FormEvent } from 'react'
import { Docket, DocketHeader, DocketRow } from '@/components/app/docket'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { env } from '@/env'

const MCP_URL = `${
  env.VITE_CONVEX_SITE_URL ?? env.VITE_CONVEX_URL.replace(/\.cloud$/, '.site')
}/mcp`

function copy(text: string) {
  void navigator.clipboard.writeText(text).then(() => toast.success('Copied'))
}

const messageOf = (cause: unknown, fallback: string) =>
  (cause as { data?: unknown }).data?.toString() ?? fallback

/**
 * How to connect an agent, the code box for agents that started from a pasted
 * URL, and the agents and API keys already connected.
 */
export function AgentConnections({
  onRequest,
}: {
  onRequest: (requestId: string) => void
}) {
  const connections = useQuery(api.mcp.listConnections)
  const revoke = useMutation(api.mcp.revokeConnection)
  const findRequest = useMutation(api.mcp.findAuthRequest)
  const createApiKey = useAction(api.mcp.createApiKey)
  const [code, setCode] = useState('')
  const [keyName, setKeyName] = useState('')
  const [apiKey, setApiKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submitCode(event: FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      const requestId = await findRequest({ userCode: code })
      if (requestId) onRequest(requestId)
      else
        setError('No agent is waiting with that code. Check it and try again.')
    } catch (cause) {
      setError(messageOf(cause, 'Unable to check that code. Try again.'))
    }
  }

  async function submitKey(event: FormEvent) {
    event.preventDefault()
    try {
      setApiKey(
        (await createApiKey({ name: keyName.trim() || 'API key' })).apiKey,
      )
      setKeyName('')
    } catch (cause) {
      toast.error(messageOf(cause, 'Unable to create an API key'))
    }
  }

  const command =
    apiKey &&
    `claude mcp add --transport http todo ${MCP_URL} --header "Authorization: Bearer ${apiKey}"`

  return (
    <div className="agent-grid text-sm leading-relaxed">
      <section className="journal-panel flex flex-col gap-3"><h3 className="text-base font-semibold">Connect with a URL</h3>
        <p>
          Add this URL as a connector in your agent. It signs in here, and can
          then add, change and complete your tasks, log habits and plan your
          days, as you would in the app.
        </p>
        <div className="flex gap-2">
          <Input
            readOnly
            value={MCP_URL}
            className="font-mono"
            aria-label="MCP server URL"
          />
          <Button variant="outline" size="icon" onClick={() => copy(MCP_URL)}>
            <Copy />
            <span className="sr-only">Copy URL</span>
          </Button>
        </div>
      </section>

      <form
        onSubmit={(event) => void submitCode(event)}
        className="journal-panel flex flex-col gap-3"
      >
        <Label htmlFor="agent-code">Has an agent given you a code?</Label>
        <div className="flex gap-2">
          <Input
            id="agent-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="font-mono"
            autoComplete="off"
          />
          <Button type="submit" variant="outline" disabled={!code.trim()}>
            Continue
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </form>

      <Docket>
        <DocketHeader label="Connected agents" />
        {connections === undefined ? null : connections.length === 0 ? (
          <DocketRow>
            <p className="text-muted-foreground">No agents are connected.</p>
          </DocketRow>
        ) : (
          connections.map((connection) => (
            <DocketRow key={connection.id}>
              <div className="min-w-0 flex-1">
                <p className="truncate">{connection.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {connection.kind === 'apiKey' ? 'API key' : 'Agent'} ·{' '}
                  {connection.scopes.join(', ')}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void revoke({ id: connection.id })}
              >
                Disconnect
              </Button>
            </DocketRow>
          ))
        )}
      </Docket>

      <form
        onSubmit={(event) => void submitKey(event)}
        className="journal-panel flex flex-col gap-3"
      >
        <Label htmlFor="api-key-name">API key for command-line agents</Label>
        <div className="flex gap-2">
          <Input
            id="api-key-name"
            value={keyName}
            onChange={(event) => setKeyName(event.target.value)}
            placeholder="e.g. Claude Code on my laptop"
          />
          <Button type="submit" variant="outline">
            <KeyRound />
            Create
          </Button>
        </div>
        {command && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
              Copy it now; it won’t be shown again. For Claude Code:
            </p>
            <div className="flex gap-2">
              <Input
                readOnly
                value={command}
                className="font-mono"
                aria-label="Claude Code command"
              />
              <Button
                variant="outline"
                size="icon"
                onClick={() => copy(command)}
              >
                <Copy />
                <span className="sr-only">Copy command</span>
              </Button>
            </div>
          </div>
        )}
      </form>
    </div>
  )
}
