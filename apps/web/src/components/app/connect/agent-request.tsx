import { useState } from 'react'
import { useAction, useQuery } from 'convex/react'
import { Check } from 'lucide-react'
import { api } from '@todo/backend/convex/_generated/api'
import { Docket, DocketHeader, DocketRow } from '@/components/app/docket'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'

/** Where an agent sends the user back to, shown as its host (or scheme, for desktop apps). */
function destination(redirectUri: string) {
  try {
    const url = new URL(redirectUri)
    return url.host || url.protocol.replace(/:$/, '')
  } catch {
    return redirectUri
  }
}

/** Lets the signed-in user approve or deny an AI agent's request to use their To-do. */
export function AgentRequest({ requestId }: { requestId: string }) {
  const request = useQuery(api.mcp.getAuthRequest, { requestId })
  const authorize = useAction(api.mcp.authorize)
  const [confirmed, setConfirmed] = useState(false)
  const [pending, setPending] = useState(false)
  const [decided, setDecided] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (request === undefined) return <Spinner />
  if (request === null)
    return (
      <p className="text-sm text-muted-foreground">
        This request has expired. Start again from your agent.
      </p>
    )

  const approved =
    decided ??
    (request.status === 'pending' ? null : request.status === 'approved')
  if (approved !== null)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {approved
          ? 'Connected. You can go back to your agent.'
          : 'You turned this agent away. You can close this page.'}
      </p>
    )

  async function decide(approve: boolean) {
    setPending(true)
    setError(null)
    try {
      const { redirectUrl } = await authorize({
        requestId,
        approve,
        ...(request?.userCode ? { userCode: request.userCode } : {}),
      })
      if (redirectUrl) window.location.assign(redirectUrl)
      else {
        setDecided(approve)
        setPending(false)
      }
    } catch (cause) {
      setError(
        (cause as { data?: unknown }).data?.toString() ??
          'To-do could not finish this. Start again from your agent.',
      )
      setPending(false)
    }
  }

  const device = request.kind === 'device'
  return (
    <>
      <p className="text-sm leading-relaxed">
        <span className="font-medium">
          {request.clientName ?? 'An AI agent'}
        </span>{' '}
        <span className="text-muted-foreground">
          (the name it gives itself, unverified)
        </span>{' '}
        wants to use your To-do account as you.
        {request.redirectUri && (
          <>
            {' '}
            It will send you back to{' '}
            <span className="font-medium">
              {destination(request.redirectUri)}
            </span>
            .
          </>
        )}
      </p>
      <Docket>
        <DocketHeader label="The agent will be able to" />
        {request.scopes.map((scope) => (
          <DocketRow key={scope.name}>
            <Check className="mt-0.5 size-4 shrink-0 text-chart-3" />
            <p className="text-sm leading-relaxed">{scope.description}</p>
          </DocketRow>
        ))}
      </Docket>
      {device && (
        <div className="flex flex-col gap-3">
          <p className="font-mono text-2xl tracking-[0.2em]">
            {request.userCode}
          </p>
          <Label className="font-normal">
            <Checkbox
              checked={confirmed}
              onCheckedChange={(value) => setConfirmed(value === true)}
            />
            This is the code my agent is showing
          </Label>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending || (device && !confirmed)}
          onClick={() => void decide(true)}
        >
          {pending && <Spinner />}
          Allow
        </Button>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => void decide(false)}
        >
          Deny
        </Button>
      </div>
    </>
  )
}
