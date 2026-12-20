import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import '@/components/app/island/landing.css'
import { ArrowLeft } from 'lucide-react'
import { toast } from 'sonner'
import { motion } from 'motion/react'
import { z } from 'zod'
import { zodValidator } from '@tanstack/zod-adapter'
import { Button } from '@/components/ui/button'
import { authClient } from '@/lib/auth-client'
import { GoogleLogo } from '@/components/app/auth/google-logo'
import { ThemeSwitcher } from '@/components/ui/theme-switcher'
import { SignupPageSkeleton } from '@/components/app/auth/signup-page-skeleton'

const signUpPageSearchParams = z.object({
  redirectUrl: z.string().optional(),
})

function getSafeCallbackUrl(redirectUrl: string | undefined): string {
  const defaultUrl = '/today#island'
  if (!redirectUrl || redirectUrl.trim() === '') {
    return defaultUrl
  }
  const trimmed = redirectUrl.trim()

  // Relative path: must start with "/" but not "//"
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed
  }

  // Absolute URL: must be same-origin
  try {
    const baseOrigin =
      typeof window !== 'undefined' ? window.location.origin : ''
    const url = new URL(trimmed, baseOrigin)
    if (url.origin === baseOrigin) {
      return trimmed
    }
  } catch {
    // Invalid URL
  }

  return defaultUrl
}

export const Route = createFileRoute('/(auth)/signup')({
  beforeLoad: ({ context, search }) => {
    if (context.isAuthenticated) {
      // Signed in already: carry on to where sign-in was asked for.
      throw redirect({ href: getSafeCallbackUrl(search.redirectUrl) })
    }
  },
  validateSearch: zodValidator(signUpPageSearchParams),
  pendingComponent: SignupPageSkeleton,
  component: SignUpPage,
})

function SignUpPage() {
  const { redirectUrl } = Route.useSearch()
  function handleGoogleSignUp() {
    const googleSignInHandler = authClient.signIn.social({
      provider: 'google',
      callbackURL: getSafeCallbackUrl(redirectUrl),
    })
    toast.promise(googleSignInHandler, {
      loading: 'Signing in',
      error: 'Could not sign in with Google',
    })
  }

  return (
    <div className="min-h-screen bg-background flex">
      <div className="hidden lg:flex lg:w-1/2 bg-linear-to-b from-[#211c43] to-[#504477] text-[#fff7de] flex-col justify-between p-12">
        <Link to="/" className="tod-wordmark">
          <img src="/favicon.png" alt="" width={54} height={54} />
          Todo
        </Link>
        <div className="max-w-sm">
          <h2 className="text-5xl font-extrabold tracking-tight leading-tight mb-4">
            Welcome to
            <br />
            Ember Isle
          </h2>
          <p className="text-lg leading-relaxed">
            Your quests, focus sessions and habit garden travel with you across
            devices.
          </p>
        </div>
        <p className="text-sm">© {new Date().getFullYear()} Todo</p>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-12 relative">
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <ThemeSwitcher />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-sm"
        >
          <Link to="/">
            <button className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-10">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
          </Link>

          <div className="mb-8">
            <img
              className="mb-5 lg:hidden"
              src="/favicon.png"
              width={68}
              height={68}
              alt="Todo"
            />
            <h1 className="text-2xl font-bold tracking-tight mb-2">
              Enter your island
            </h1>
            <p className="text-sm text-muted-foreground">
              Sign in or create an account to save your progress.
            </p>
          </div>

          <Button
            onClick={handleGoogleSignUp}
            variant="outline"
            className="w-full h-11 text-sm rounded-md border-border justify-center gap-2.5 hover:bg-accent transition-colors"
          >
            <GoogleLogo className="h-4 w-4" />
            Continue with Google
          </Button>
        </motion.div>
      </div>
    </div>
  )
}
