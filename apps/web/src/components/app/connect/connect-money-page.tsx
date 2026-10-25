import { useState } from 'react'
import { useAction, useQuery } from 'convex/react'
import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { api } from '@todo/backend/convex/_generated/api'
import { Docket, DocketHeader, DocketRow } from '@/components/app/docket'
import { Button } from '@/components/ui/button'

const ALLOWS = [
  'Show your bills and loan repayments on To-do’s calendar.',
  'Hear when you mark a bill paid here, to record it in Money.',
  'Remind you on Today when the day’s spending isn’t logged yet.',
]

/** Where Money sends the user to approve connecting the two apps. */
export function ConnectMoneyPage({ state }: { state?: string }) {
  const approve = useAction(api.money.actions.approveConnect)
  const disconnect = useAction(api.money.actions.disconnect)
  const connection = useQuery(api.money.queries.connection)
  const [approving, setApproving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function connect() {
    if (!state) return
    setApproving(true)
    setError(null)
    try {
      window.location.assign(await approve({ state }))
    } catch (cause) {
      setApproving(false)
      setError(
        (cause as { data?: unknown }).data?.toString() ??
          'To-do could not approve this connection. Start again from Money.',
      )
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 p-4 py-10 sm:p-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Connect Money
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {state
            ? connection
              ? 'Money is already connected. Connecting again replaces that connection.'
              : 'Money is asking to work with your To-do account.'
            : connection
              ? 'Money is connected. Its bills show on your calendar.'
              : 'Start from the Money app: open Settings there and choose Connect To-do.'}
        </p>
      </div>

      {state ? (
        <>
          <Docket>
            <DocketHeader label="Money will be able to" />
            {ALLOWS.map((line) => (
              <DocketRow key={line}>
                <Check className="mt-0.5 size-4 shrink-0 text-chart-3" />
                <p className="text-sm leading-relaxed">{line}</p>
              </DocketRow>
            ))}
          </Docket>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={approving} onClick={() => void connect()}>
              {approving ? 'Connecting…' : 'Connect Money'}
            </Button>
            <Button variant="outline" asChild>
              <Link to="/calendar">Not now</Link>
            </Button>
          </div>
        </>
      ) : connection ? (
        <Button variant="outline" className="w-fit" onClick={() => void disconnect()}>
          Disconnect Money
        </Button>
      ) : null}
    </div>
  )
}
