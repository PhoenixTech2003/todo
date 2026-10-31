# Todo

One repo for the todo apps and the Convex backend they share.

| Path | What |
| --- | --- |
| `apps/web` | TanStack Start web app, deployed to Vercel |
| `apps/mobile` | Expo app, built and updated with EAS |
| `apps/desktop` | Electron app that runs the web app's pages; see [its README](apps/desktop/README.md) |
| `packages/backend` | The Convex backend (`@todo/backend`) both apps import |

## Develop

```bash
bun install
bun run backend   # convex dev
bun run web       # http://localhost:3000
bun run mobile    # expo start
```

Env files: `apps/web/.env.local`, `apps/mobile/.env.local`, and
`packages/backend/.env.local` (just `CONVEX_DEPLOYMENT`).

Checks across every package: `bun run typecheck`, `bun run test`, `bun run lint`.

## Deploy

- **Backend**: `bun run --cwd packages/backend deploy` (`convex deploy`). This
  is the only place Convex functions are deployed from.
- **Web (Vercel)**: set the project's Root Directory to `apps/web`. Vercel
  installs from the repo root with Bun and the TanStack Start/Nitro build
  writes `.vercel/output`. Environment variables stay as they were.
- **Mobile (EAS)**: run `bunx eas-cli build` / `bunx eas-cli update` from
  `apps/mobile`.
