import { useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { z } from 'zod'
import { zodValidator } from '@tanstack/zod-adapter'
import { Button } from '@/components/ui/button'
import { ThemeSwitcher } from '@/components/ui/theme-switcher'

const search = z.object({ redirectUrl: z.string().optional() })

const safeNext = (url?: string) => (url?.startsWith('/') && !url.startsWith('//') ? url : '/today')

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
    <main className="relative flex min-h-svh flex-1 items-center justify-center bg-background px-6 py-12">
      <div className="absolute top-6 right-6">
        <ThemeSwitcher />
      </div>
      <div className="flex w-full max-w-sm flex-col items-start gap-6">
        <p className="text-xl font-bold tracking-tight">
          To<span className="text-primary">do</span>
        </p>
        <h1 className="text-4xl leading-[1.1] font-bold tracking-tight text-balance">
          Your tasks, lists and focus time.
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground">
          Sign in with your browser. Todo opens the web app, where you approve
          this computer.
        </p>
        <Button
          size="lg"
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
          {pending ? 'Waiting for the browser…' : 'Sign in with the browser'}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </main>
  )
}
