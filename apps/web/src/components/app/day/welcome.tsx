import { Wordmark } from '../wordmark'
import { PlannerPreview } from './planner-preview'
import type { ReactNode } from 'react'
import './welcome.css'

export function Welcome({
  action,
  navigation,
  error,
  children,
}: {
  children?: ReactNode
  action: ReactNode
  navigation?: ReactNode
  error?: string | null
}) {
  return (
    <main className="welcome">
      <header>
        <Wordmark />
        {navigation}
      </header>
      <div className="welcome-pitch">
        <h1>Make today count.</h1>
        <p>Plan your tasks, build steady habits, and find time to focus.</p>
        {action}
        {error && <p role="alert">{error}</p>}
      </div>
      <PlannerPreview />
      {children}
    </main>
  )
}
