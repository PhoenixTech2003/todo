import { httpRouter } from 'convex/server'
import { authComponent, createAuth } from './auth'
import * as money from './money/http'
import * as notes from './notes/http'
import { easBuild } from './releases/http'
import { mcp } from './mcp'

const http = httpRouter()

authComponent.registerRoutes(http, createAuth)
// AI agents: `/mcp`, `/mcp/oauth/*` and the OAuth `/.well-known/*` documents.
mcp.registerRoutes(http)

// Called by the Notes app's backend.
http.route({ path: '/notes/exchange', method: 'POST', handler: notes.exchange })
http.route({ path: '/notes/lists', method: 'POST', handler: notes.lists })
http.route({ path: '/notes/transfer', method: 'POST', handler: notes.transfer })
http.route({
  path: '/notes/disconnect',
  method: 'POST',
  handler: notes.disconnect,
})
http.route({ path: '/notes/calendar', method: 'POST', handler: notes.calendar })
http.route({ path: '/notes/complete', method: 'POST', handler: notes.complete })
http.route({
  path: '/notes/reschedule',
  method: 'POST',
  handler: notes.reschedule,
})
http.route({
  path: '/notes/calendar-mirror',
  method: 'POST',
  handler: notes.calendarMirror,
})
// Called by the Money app's backend.
http.route({ path: '/money/exchange', method: 'POST', handler: money.exchange })
http.route({
  path: '/money/calendar-mirror',
  method: 'POST',
  handler: money.calendarMirror,
})
http.route({ path: '/money/disconnect', method: 'POST', handler: money.disconnect })
// Called by EAS when a build finishes.
http.route({ path: '/eas/build', method: 'POST', handler: easBuild })

export default http
