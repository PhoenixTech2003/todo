import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'

const root = resolve(__dirname, '../..')
const web = resolve(root, 'apps/web')
const renderer = resolve(__dirname, 'src/renderer')

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()] },
  preload: { plugins: [externalizeDepsPlugin()] },
  renderer: {
    root: renderer,
    // The web app's chime, icons and fonts, fetched by path.
    publicDir: resolve(web, 'public'),
    build: { target: 'esnext' },
    resolve: {
      // Convex and better-auth may carry their own nested React; one copy only.
      dedupe: ['react', 'react-dom'],
      // The renderer runs the web app's route tree ('@'), with the TanStack
      // Start and landing-page parts swapped out. Specific aliases come first.
      alias: [
        { find: /^\.\/routes\/__root$/, replacement: resolve(renderer, 'routes/root.tsx') },
        { find: /^\.\/routes\/index$/, replacement: resolve(renderer, 'routes/index.tsx') },
        { find: /^\.\/routes\/\(auth\)\/signup$/, replacement: resolve(renderer, 'routes/sign-in.tsx') },
        { find: /^\.\/routes\/api\/auth\/\$$/, replacement: resolve(renderer, 'routes/no-auth-api.ts') },
        { find: '@/lib/auth-client', replacement: resolve(renderer, 'auth-client.ts') },
        { find: '~', replacement: renderer },
        { find: '@', replacement: resolve(web, 'src') },
      ],
    },
    plugins: [react(), tailwindcss()],
  },
})
