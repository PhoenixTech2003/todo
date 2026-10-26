import { defineApp } from 'convex/server'
import mcp from '@convex-dev/mcp/convex.config.js'
import betterAuth from './betterAuth/convex.config'

const app = defineApp()
app.use(betterAuth)
// Serves `/mcp` and its OAuth routes at the HTTP origin root (see mcp.ts).
app.use(mcp)
export default app
