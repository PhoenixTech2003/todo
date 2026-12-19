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

The desktop home is a Three.js island. Move your character with WASD or the arrow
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
| Garden | See habit progress in the garden and open a single habit to inspect its plants |
| Clock tower | View the calendar and open Plan |
| Temple | Open the Stoic challenge and evening review |

A visit keeps the scene interactive beside a scrollable journal. Use the
expand button for the full page. Click your character to make it jump, tap the
stream for ripples, or tap the current landmark or its caption. With the
canvas focused, Enter pets your character at home and activates a landmark on a visit.
The speaker toggles island sounds independently of timer and reminder alerts.
Sound starts on interaction and pauses when the window loses focus or the
journal is expanded.

Garden plants bloom for a daily check-in or a weekly check-in since Monday.
Break habits turn green after a clean day and bloom after three. Missed
days or weeks and logged slips cause wilting, then decay beyond the habit
grace period. Checking in again or completing a clean day restores growth.
The bed shares 15 plants across habits. When multiple habits share a plant,
it shows the one most in need of care.

The daily quest list shows tasks due today. Quick add files a task in the
Inbox. Click its title for full details, including subtasks and reminders.
Close the panel or press Escape to return to the same spot on the island.

**List view** and **3D view** in the header switch layouts on the current
page. **Ember Isle** in the sidebar goes straight to the island home.

Choose a fox, rabbit, panda or black cat from the portrait beside your XP
bar in either view, or click a different animal on the island to play as it.
Desktop remembers the character and view. Both use the same task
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
