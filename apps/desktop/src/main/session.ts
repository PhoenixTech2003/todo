import { app, safeStorage } from 'electron'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * The Better Auth session token, encrypted with the OS keychain where one is
 * available. It never reaches the renderer; the renderer only gets short-lived
 * Convex JWTs.
 */
const file = () => join(app.getPath('userData'), 'session.bin')

export async function saveSession(token: string) {
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(token) : Buffer.from(token, 'utf8')
  await writeFile(file(), data, { mode: 0o600 })
}

export async function loadSession() {
  try {
    const data = await readFile(file())
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(data) : data.toString('utf8')
  } catch {
    return null
  }
}

export async function clearSession() {
  await rm(file(), { force: true })
}
