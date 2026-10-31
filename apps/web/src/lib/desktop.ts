import type { DesktopShell } from '@/types/desktop'

/** The desktop app's bridge; absent in a browser and while prerendering. */
export const desktop =
  typeof window === 'undefined'
    ? undefined
    : (window as unknown as { desktop?: DesktopShell }).desktop
