import { useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { zodValidator } from '@tanstack/zod-adapter'
import { Preview } from '~/island/Preview'

const search = z.object({ redirectUrl: z.string().optional() })

const safeNext = (url?: string) => (url?.startsWith('/') && !url.startsWith('//') ? url : '/')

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
    <Preview
      actions={
        <>
          <button
            className="switch-view glass"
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
            {pending ? 'Waiting…' : 'Sign in'}
          </button>
          {error && <p role="alert">{error}</p>}
        </>
      }
    />
  )
}
