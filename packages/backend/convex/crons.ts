import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

// Each user's evening draft starts within 15 minutes of their chosen time.
crons.interval(
  'draft tomorrow’s plans',
  { minutes: 15 },
  internal.planner.mutations.runDue,
  {},
)

export default crons
