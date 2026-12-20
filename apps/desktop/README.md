# Desktop app

An Electron app (electron-vite) that runs the web app's pages, the same way the
Notes and Money desktop apps do. Its renderer loads `apps/web`'s route tree and
swaps out the few parts that need TanStack Start or a web server:

| Web module | Desktop replacement |
| --- | --- |
| `routes/__root` | `src/renderer/routes/root.tsx` (no server functions) |
| `routes/index` | `src/renderer/routes/index.tsx` (Today) |
| `routes/(auth)/signup` | `src/renderer/routes/sign-in.tsx` |
| `routes/api/auth/$` | `src/renderer/routes/no-auth-api.ts` |
| `@/lib/auth-client` | `src/renderer/auth-client.ts` (over IPC) |

Production serves the renderer from `app://todo`, so real paths work.

## Daily workspace

Today opens your tasks, habits and focus timer. Use the navigation sidebar to access all pages. Every completed task adds 10 XP and every 100 XP advances a level. Reopening or deleting a task removes its XP.

## Signing in

The app opens `/connect/desktop` on the web app with a localhost port. Approving
there hands it a one-time token (Better Auth `oneTimeToken`), which the main
process exchanges for a session kept as a bearer token, encrypted with the OS
keychain. The renderer only gets short-lived Convex JWTs over IPC.

## Notifications and the tray

There is no push service here. Reminders arrive by watching the `desktopAlerts`
table; a pomodoro phase ends by counting down locally, which also works offline.
Either way the main process shows a silent notification and the renderer plays
`apps/web/public/sounds/alert.wav`. Closing the window keeps the app in the
tray, with the time left in the tray's tooltip, so both keep working. Quit from
the tray menu.

## Running

Copy `.env.example` to `.env` (and `.env.prod.local` for production), then:

```sh
bun run --cwd apps/desktop setup    # once: bun doesn't run Electron's download
bun run --cwd apps/desktop dev      # against the dev deployment
bun run --cwd apps/desktop package  # the AppImage, in apps/desktop/dist
```
