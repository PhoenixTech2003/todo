import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { motion } from 'motion/react'
import { z } from 'zod'
import { zodValidator } from '@tanstack/zod-adapter'
import { Wordmark } from '@/components/app/wordmark'
import '@/components/app/day/welcome.css'
import { movedSignInPage, signInUrl } from '@/lib/sign-in-url'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import { GoogleLogo } from '@/components/app/auth/google-logo'
import { ThemeSwitcher } from '@/components/ui/theme-switcher'
import { SignupPageSkeleton } from '@/components/app/auth/signup-page-skeleton'

const signUpPageSearchParams = z.object({
  redirectUrl: z.string().optional(),
})

export const Route = createFileRoute('/(auth)/signup')({
  beforeLoad: ({ context, search }) => {
    if (context.isAuthenticated) {
      // Signed in already: carry on to where sign-in was asked for.
      throw redirect({
        href: signInUrl(window.location.origin, search.redirectUrl),
      })
    }
    if (typeof window !== 'undefined') {
      const moved = movedSignInPage(window.location.host, search.redirectUrl)
      if (moved) throw redirect({ href: moved })
    }
  },
  validateSearch: zodValidator(signUpPageSearchParams),
  pendingComponent: SignupPageSkeleton,
  component: SignUpPage,
})

function SignUpPage() {
  const { redirectUrl } = Route.useSearch()
  const [pending, setPending] = useState(false)

  async function handleGoogleSignUp() {
    setPending(true)
    try {
      const { error } = await authClient.signIn.social({
        provider: 'google',
        callbackURL: signInUrl(window.location.origin, redirectUrl),
      })
      if (error) toast.error(error.message || 'Could not sign in with Google')
    } catch {
      toast.error('Could not reach Google sign-in. Please try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="welcome auth-page">
      <header>
        <Link to="/">
          <Wordmark />
        </Link>
        <ThemeSwitcher />
      </header>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="auth-form"
      >
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8"
        >
          <ArrowLeft size={16} /> Back
        </Link>
        <div className="mb-7">
          <h1 className="text-3xl font-bold tracking-tight mb-2">
            Welcome to Todo
          </h1>
          <p className="text-[15px] text-muted-foreground">
            Sign in or create an account to keep your day in sync across
            devices.
          </p>
        </div>

        <Button
          onClick={handleGoogleSignUp}
          disabled={pending}
          variant="outline"
          className="w-full h-11 text-sm rounded-md border-border justify-center gap-2.5 hover:bg-accent transition-colors"
        >
          <GoogleLogo className="h-4 w-4" />
          {pending ? 'Opening Google…' : 'Continue with Google'}
        </Button>
      </motion.div>
    </main>
  )
}
