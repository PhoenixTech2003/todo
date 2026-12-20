import { useState } from 'react'
import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { ArrowRight, Compass, RotateCcw } from 'lucide-react'
import { Preview } from '@todo/island'
import { DownloadApk } from '@/components/app/download-apk'
import '@/components/app/island/landing.css'

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    if (context.isAuthenticated)
      throw redirect({ to: '/today', hash: 'island' })
  },
  component: LandingPage,
})

function LandingPage() {
  const [exploring, setExploring] = useState(false)
  return (
    <Preview
      intro={
        !exploring && (
          <div className="isle-welcome">
            <header>
              <div className="tod-wordmark">
                <img src="/favicon.png" width="54" height="54" alt="" />
                Todo
              </div>
              <Link to="/signup">
                Sign in <ArrowRight size={18} />
              </Link>
            </header>
            <div className="welcome-copy">
              <h1>
                Your day on
                <br />
                <em>Ember Isle</em>
              </h1>
              <p>
                Turn tasks into quests, grow a garden with your habits, and find
                a quiet spot to focus.
              </p>
              <button onClick={() => setExploring(true)}>
                <Compass size={23} />
                Explore the island
              </button>
              <DownloadApk className="welcome-download" size="sm" />
            </div>
          </div>
        )
      }
      actions={
        <>
          <button
            aria-label="Back to welcome"
            className="glass round"
            onClick={() => setExploring(false)}
          >
            <RotateCcw />
          </button>
          <Link to="/signup" className="glass switch-view">
            Sign in
          </Link>
        </>
      }
    />
  )
}
