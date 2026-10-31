import { createFileRoute } from '@tanstack/react-router'

/** The web server's auth handler; desktop talks to Convex from the main process. */
export const Route = createFileRoute('/api/auth/$')({})
