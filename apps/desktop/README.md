# Desktop app

An Electron app (electron-vite) that runs the web app's pages, the same way the
Notes and Money desktop apps do. Its renderer loads `apps/web`'s route tree and
swaps out the few parts that need TanStack Start or a web server:

| Web module | Desktop replacement |
| --- | --- |
| `routes/__root` | `src/renderer/routes/root.tsx` (no server functions) |
| `routes/index` | `src/renderer/routes/index.tsx` (Ember Isle) |
| `routes/(auth)/signup` | `src/renderer/routes/sign-in.tsx` |
| `routes/api/auth/$` | `src/renderer/routes/no-auth-api.ts` |
| `@/lib/auth-client` | `src/renderer/auth-client.ts` (over IPC) |

Production serves the renderer from `app://todo`, so real paths work.

## Ember Isle

The desktop home is a Three.js island. Move the fox with WASD or the arrow
keys, drag to orbit, and scroll to zoom. The sign-in screen lets you try it
with temporary sample quests and a local timer.

After signing in, select a landmark or walk up and press **E**. The Places
menu also opens every page from the traditional sidebar, including Wrapped
and AI agents, and has the sync, theme and sign-out controls.

| Landmark | What you can do |
| --- | --- |
| Quest board | Manage today's tasks and overdue work, search and filter |
| Cabin | Manage workspaces and lists |
| Mailbox | Open the Inbox and manage tasks and reminders |
| Campfire | Run focus sessions, choose tasks, review statistics and adjust settings |
| Garden | Track habits. Each positive check-in opens three flowers today, up to 15 |
| Clock tower | View the calendar and open Plan |
| Temple | Open the Stoic challenge and evening review |

The daily quest list shows tasks due today. Quick add files a task in the
Inbox. Click its title for full details, including subtasks and reminders.
Close the panel or press Escape to return to the same spot on the island.

**List view** switches to the traditional layout. Choose **Ember Isle** in
its sidebar to return. Desktop remembers the view. Both use the same task
records and Pomodoro timer. Each completed task contributes 10 XP and every
100 XP adds a level. Reopening or deleting a task removes its XP. Habit XP
and its existing decay rules remain separate.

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
