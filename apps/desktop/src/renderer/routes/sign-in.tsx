import { useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { zodValidator } from '@tanstack/zod-adapter'
import { Welcome } from '@/components/app/day/welcome'

const search = z.object({ redirectUrl: z.string().optional() })

const safeNext = (url?: string) =>
  url?.startsWith('/') && !url.startsWith('//') ? url : '/'

export const Route = createFileRoute('/(auth)/signup')({
  validateSearch: zodValidator(search),
  beforeLoad: ({ context, search: { redirectUrl } }) => {
    if (context.isAuthenticated) throw redirect({ href: safeNext(redirectUrl) })
  },
  component: SignIn,
})

function SignIn() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { redirectUrl } = Route.useSearch()
  return (
    <Welcome
      error={error}
      action={
        <button
          className="welcome-start"
          title="Sign in with your browser to load your tasks"
          disabled={pending}
          onClick={async () => {
            setPending(true)
            setError(null)
            const result = await window.desktop.signIn()
            setPending(false)
            if (!result.ok) return setError(result.error)
            // Start fresh, as when opening the app signed in. Switching Convex
            // auth in place briefly reads as signed out.
            window.location.replace(safeNext(redirectUrl))
          }}
        >
          {pending ? 'Waiting for browser…' : 'Sign in with browser'}
        </button>
      }
    />
  )
}
