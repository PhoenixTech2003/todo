# Todo — mobile

The Expo port of the [web app](../web): workspaces, lists,
todos with subtasks and recurrence, the inbox, today, a calendar and habits.
The native companion uses five tabs. Today shows the same level and task XP as the web and desktop island. The 3D scene stays on web and desktop.
It is local-first like the web app and syncs through the same Convex backend.

- **Expo SDK 57**, Expo Router (typed routes, React Compiler), development builds
- **Legend State 3** for all app state, persisted with its React Native MMKV
  plugin, synced to Convex with `syncedCrud`
- **NativeWind 5** (Tailwind CSS 4) with the Ember Isle palette, light and dark
- **Better Auth** (Google) through `@convex-dev/better-auth` and `@better-auth/expo`
- **Push notifications** with a custom chime and an in-app pop-up
- **Today widget** on the iOS and Android home screens

## Setup

```bash
bun install            # from the repo root
bun run backend        # from the repo root: convex dev for packages/backend
bunx eas-cli init      # an EAS project ID is required for push tokens
bun run ios            # or: bun run android — builds a development client
```

`.env.local` needs `EXPO_PUBLIC_CONVEX_URL` and `EXPO_PUBLIC_CONVEX_SITE_URL`
(see `.env.example`). The Convex deployment needs `SITE_URL`,
`BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, as for the
web app.

Expo Go cannot run this app: MMKV, widgets and the custom notification sound
are native. Build a development client with `bun run ios|android` or
`bunx eas-cli build --profile development`.

Checks: `bun run typecheck`, `bun run lint`, `bun run test`, `bunx expo-doctor`.

## The Convex backend

The backend lives in [`packages/backend/convex`](../../packages/backend/convex)
and is shared with the web app, which imports it as `@todo/backend`. Mobile-only
pieces there: the `expo()` Better Auth plugin (`auth.ts`), the `expoPushTokens`
table, and push delivery through the Expo push service
(`notifications/push.ts`, `notifications/reminders.ts`).

Google sign-in redirects to `SITE_URL/api/auth/callback/google`. If `SITE_URL`
is the web app, that route must keep proxying to Convex (it does in the web
app); otherwise point `SITE_URL` at the Convex site URL and add that callback
to the Google OAuth client.

## How state works

Everything the screens read comes from Legend observables:

- `src/state/replica.ts` — the account's records (`syncedCrud`), the intent
  journal for offline writes, and sync status, persisted to MMKV per user.
  Ported from the web app; `actions.ts`, `selectors.ts` and `model.ts` are
  unchanged apart from imports.
- `src/state/session.ts` — the signed-in user, persisted so the app and the
  widget open offline.
- `src/state/ui.ts` — the notification pop-up, toasts and the push token.
- Screens and forms keep their own state in `useObservable` and bind inputs to
  it (`Field`, `SearchBar`, `Segmented` in `src/components/ui.tsx`).

The replica watches the Convex `sync.queries.head` revision and pulls on
change, on reconnect (`expo-network`) and when the app returns to the
foreground. Writes commit locally first and sync parents before children, as
on the web.

## Reminders and notifications

Reminders are synced fields, so they can be set from either app — the todo
detail sheet (**Remind**) and the bell on each habit here, or the todo sheet
and habit sheet on the web. Convex schedules them
(`packages/backend/convex/notifications/reminders.ts`) and sends them through the Expo push
service to the user's registered phones only; the web app never registers an
Expo token, so it is never notified.

- **Todo**: one moment (`reminderAt`), picked from presets relative to the due
  time or chosen freely. Recurring todos carry it to the next occurrence at the
  same distance from the due date. Not sent if the todo is already completed.
- **Habit**: a time of day plus optional weekdays (`reminderTime`,
  `reminderDays`, in the device's time zone). Skipped when the habit is already
  marked for the day (daily) or the week (weekly).
- A todo without its own reminder still gets the overdue push when its due
  time passes.

The pure scheduling rules live in `packages/backend/convex/notifications/reminderTimes.ts` and
are shared by the server and both apps.

Every push:

- Sound: `assets/sounds/todo_alert.wav` — a three-note lantern chime from
  `scripts/make-alert-sound.py`, bundled by the `expo-notifications` plugin, so a
  new one needs a new build, not an OTA. Android plays it through the `alerts`
  channel, which refers to the sound by file name: replacing the file keeps
  working, while **a different file name needs a new channel**, as a channel's
  sound cannot change after it is created.
- Actions: a **Mark done** button (categories `todo` and `habit`).
- In the foreground the system banner is replaced by an in-app pop-up
  (`src/components/notification-popup.tsx`) with **View** and **Mark done**.
- Account sheet → **Play a test reminder** previews the chime and pop-up.

## Daily Overview widget

Mirrors the Today page's daily summary: completion ring, remaining/completed
counts, and the current headline. Only tasks due today contribute to the
summary. Tap the card to open Today or “Plan your day” to add a task for today.

- **iOS** (`src/widgets/TodayWidget.tsx`, `expo-widgets`, iOS 17+): medium and
  large layouts use a native circular gauge and links into the app.
- **Android** (`src/widgets/android`, `react-native-android-widget`): a resizable
  overview with a progress ring. The launcher refresh task reads the local replica.

The app republishes the overview whenever local data changes, on its clock tick,
and when it returns to the foreground (`src/widgets/use-today-widget.ts`). The OS
controls background widget refresh timing. Widget gallery/config changes require
an updated native build.
