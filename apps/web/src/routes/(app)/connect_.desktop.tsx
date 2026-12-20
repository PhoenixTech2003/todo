import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { zodValidator } from '@tanstack/zod-adapter'
import { Monitor } from 'lucide-react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'

const desktopSearch = z.object({
  port: z.coerce.number().int().min(1024).max(65535).optional().catch(undefined),
  state: z
    .string()
    .regex(/^[A-Za-z0-9_-]{16,128}$/)
    .optional()
    .catch(undefined),
})

export const Route = createFileRoute('/(app)/connect_/desktop')({
  validateSearch: zodValidator(desktopSearch),
  component: ConnectDesktop,
})

/**
 * The desktop app opens this page in the browser with the port it listens on.
 * Approving hands it a one-time token (valid three minutes) over localhost,
 * which it exchanges for its own session.
 */
function ConnectDesktop() {
  const { port, state } = Route.useSearch()
  const { data } = authClient.useSession()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const connect = async () => {
    if (!port || !state) return
    setPending(true)
    setError(undefined)
    const result = await authClient.oneTimeToken.generate()
    if (result.error) {
      setError(result.error.message ?? 'Could not create a sign-in code')
      setPending(false)
      return
    }
    const target = new URL(`http://127.0.0.1:${port}/callback`)
    target.searchParams.set('token', result.data.token)
    target.searchParams.set('state', state)
    window.location.assign(target.toString())
  }
  return (
    <div className="journal-panel mx-auto flex max-w-xl flex-col items-start gap-5">
      <Monitor className="size-8" />
      <h1 className="text-3xl font-bold tracking-tight">
        Connect the desktop app
      </h1>
      {port && state ? (
        <>
          <p className="text-muted-foreground">
            Todo on this computer is asking to sign in as{' '}
            <span className="font-medium text-foreground">{data?.user.email}</span>
            . Only continue if you just opened it from the desktop app.
          </p>
          <Button disabled={pending} onClick={() => void connect()}>
            {pending ? 'Connecting…' : 'Connect this computer'}
          </Button>
        </>
      ) : (
        <p className="text-muted-foreground">
          Open the Todo desktop app and choose Sign in. It brings you back here
          to connect.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
