import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

// Each user's evening draft starts within 15 minutes of their chosen time.
crons.interval(
  'draft tomorrows plans',
  { minutes: 15 },
  internal.planner.mutations.runDue,
  {},
)

// Mondays and the 1st at 09:00 local, last week's and month's wraps arrive.
crons.interval(
  'wrap up weeks and months',
  { minutes: 15 },
  internal.wrapped.mutations.runDue,
  {},
)

// Each user's Stoic challenge in the morning, and the nudge to review the day.
crons.interval(
  'send stoic challenges',
  { minutes: 15 },
  internal.stoic.mutations.runDue,
  {},
)

export default crons
