import { useState } from 'react'
import { useAction, useQuery } from 'convex/react'
import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { api } from '@todo/backend/convex/_generated/api'
import { Docket, DocketHeader, DocketRow } from '@/components/app/docket'
import { Button } from '@/components/ui/button'

const ALLOWS = [
  'See your workspaces and lists, so each brainstorming note can pick one.',
  'Add a note’s tasks and subtasks to the list it picked.',
  'Hear when those tasks are done, to tick them off in the note.',
  'Offer your open ideas to the evening 3-3-3 draft.',
]

/** Where Notes sends the user to approve connecting the two apps. */
export function ConnectNotesPage({ state }: { state?: string }) {
  const approve = useAction(api.notes.actions.approveConnect)
  const connection = useQuery(api.notes.queries.connection)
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
          'To-do could not approve this connection. Start again from Notes.',
      )
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 p-4 py-10 sm:p-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Connect Notes
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {state
            ? connection
              ? 'Notes is already connected. Connecting again replaces that connection.'
              : 'Notes is asking to work with your To-do account.'
            : 'Start from the Notes app: open your account menu there and choose Connect To-do.'}
        </p>
      </div>

      {state && (
        <>
          <Docket>
            <DocketHeader label="Notes will be able to" />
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
              {approving ? 'Connecting…' : 'Connect Notes'}
            </Button>
            <Button variant="outline" asChild>
              <Link to="/plan">Not now</Link>
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
