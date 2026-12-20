import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, net, Notification, powerMonitor, protocol, shell, Tray } from 'electron'
import { extname, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { convexToken, currentUser, hasSession, signIn, signOut } from './auth'

/**
 * Production serves the renderer from app://todo rather than a file, so the
 * web app's real paths (/todos/:id, /focus) and history.pushState work as they
 * do in the browser. Dev loads the Vite server instead.
 */
const APP_ID = 'com.chiyembekezo.todo'
const ORIGIN = 'app://todo'
const DEV_URL = process.env.ELECTRON_RENDERER_URL
const RENDERER = join(__dirname, '../renderer')

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }])

let window: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
const showing = new Set<Notification>()

// Packaged builds keep resources/ beside the asar (extraResources), not inside it.
const resource = (name: string) => join(app.isPackaged ? join(process.resourcesPath, 'resources') : join(__dirname, '../../resources'), name)
const icon = () => nativeImage.createFromPath(resource('icon.png'))

function serve(request: Request) {
  const { pathname } = new URL(request.url)
  const file = join(RENDERER, decodeURIComponent(pathname))
  // Any path without a file extension is a page, answered by the app.
  const page = !extname(pathname) || !file.startsWith(RENDERER + sep)
  return net.fetch(pathToFileURL(page ? join(RENDERER, 'index.html') : file).toString())
}

const isApp = (url: string) => url.startsWith(`${ORIGIN}/`) || (!!DEV_URL && url.startsWith(DEV_URL))

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    show: false,
    title: 'Todo',
    icon: icon(),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#101A2C' : '#F7F9FC',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      // The chime and the timer have to work from the tray, unattended.
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
    },
  })
  window.once('ready-to-show', () => window?.show())
  // Closing tucks the app into the tray, where the timer and reminders go on.
  window.on('close', (event) => {
    if (quitting || !tray) return
    event.preventDefault()
    window?.hide()
  })
  window.on('closed', () => (window = null))
  // Links to other sites open in the browser, never inside the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (isApp(url)) return
    event.preventDefault()
    if (/^https?:/.test(url)) void shell.openExternal(url)
  })
  void window.loadURL(DEV_URL ?? `${ORIGIN}/`)
}

function open() {
  if (!window) return createWindow()
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

const send = (command: string) => window?.webContents.send('command', command)

function trayMenu(timer: { label: string; running: boolean } | null) {
  return Menu.buildFromTemplate([
    ...(timer
      ? ([
          { label: timer.label, enabled: false },
          { label: timer.running ? 'Pause' : 'Resume', click: () => send('toggle-timer') },
          { label: 'Stop timer', click: () => send('stop-timer') },
          { type: 'separator' },
        ] as const)
      : []),
    { label: 'Open Todo', click: open },
    { label: 'Quit', click: () => { quitting = true; app.quit() } },
  ])
}

function createTray() {
  tray = new Tray(icon().resize({ width: 22, height: 22 }))
  tray.setToolTip('Todo')
  tray.setContextMenu(trayMenu(null))
  tray.on('click', open)
}

// What the menu last showed, so a label ticking each second doesn't rebuild it
// (and close it) while it's open.
let trayState = ''

// Dev keeps its own session and data, so it can run beside the production app.
if (import.meta.env.MODE !== 'prod') app.setPath('userData', `${app.getPath('userData')}-dev`)

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', open)
  app.on('before-quit', () => (quitting = true))

  app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID)
    protocol.handle('app', serve)
    ipcMain.handle('auth:signIn', () => signIn())
    ipcMain.handle('auth:signOut', () => signOut())
    ipcMain.handle('auth:convexToken', (_, forceRefresh: boolean) => convexToken(forceRefresh))
    ipcMain.handle('auth:hasSession', () => hasSession())
    ipcMain.handle('auth:user', () => currentUser())
    // Silent, because the renderer plays the app's own chime on every OS.
    ipcMain.on('notify', (_, alert: { title: string; body: string; path: string }) => {
      const notification = new Notification({ title: alert.title, body: alert.body, icon: icon(), silent: true })
      // Held on to, or it can be collected before it's clicked.
      showing.add(notification)
      notification.on('close', () => showing.delete(notification))
      notification.on('click', () => {
        open()
        send(`open:${alert.path}`)
      })
      notification.show()
    })
    ipcMain.on('tray', (_, timer: { label: string; running: boolean } | null) => {
      tray?.setToolTip(timer?.label ?? 'Todo')
      const state = timer ? String(timer.running) : ''
      if (state !== trayState || !timer) {
        trayState = state
        tray?.setContextMenu(trayMenu(timer))
      }
    })

    // After sleep the renderer checks that sync came back (see root.tsx).
    powerMonitor.on('resume', () => send('resume'))

    createTray()
    createWindow()
    app.on('activate', open)
  })
}
