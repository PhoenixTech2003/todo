import { createFileRoute, redirect } from '@tanstack/react-router'

/** The web app's landing page has no place here: the app opens on Today. */
export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({ to: '/today' })
  },
})
