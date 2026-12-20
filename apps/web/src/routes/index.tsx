import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { DownloadApk } from '@/components/app/download-apk'
import { Welcome } from '@/components/app/day/welcome'

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    if (context.isAuthenticated) throw redirect({ to: '/today' })
  },
  component: LandingPage,
})

function LandingPage() {
  return (
    <Welcome
      navigation={
        <Link className="welcome-sign-in" to="/signup">
          Sign in <ArrowRight size={16} />
        </Link>
      }
      action={
        <Link className="welcome-start" to="/signup">
          Get started <ArrowRight size={19} />
        </Link>
      }
    >
      <div className="flex justify-center mt-9">
        <DownloadApk size="sm" />
      </div>
    </Welcome>
  )
}
