import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { Preview } from '@todo/island'
import { DownloadApk } from '@/components/app/download-apk'

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    if (context.isAuthenticated)
      throw redirect({ to: '/today', hash: 'island' })
  },
  component: LandingPage,
})

function LandingPage() {
  return (
    <Preview
      actions={
        <>
          <DownloadApk size="sm" className="island-download" />
          <Link to="/signup" className="glass switch-view">
            Sign in
          </Link>
        </>
      }
    />
  )
}
