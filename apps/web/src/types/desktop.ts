/** What the desktop app adds to the page; absent in a browser. */
export type DesktopShell = {
  /** Shows a system notification; a click opens `path` in the app. */
  notify: (alert: { title: string; body: string; path: string }) => void
  /** What the tray icon says, or null when no timer is on. */
  setTray: (tray: { label: string; running: boolean } | null) => void
  /** Called for the tray menu's commands and notification clicks. */
  onCommand: (listener: (command: string) => void) => () => void
}
