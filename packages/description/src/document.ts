import { A, createHandle, loadAutomerge } from './automerge'
import type { DescriptionDoc } from './automerge'

/** How the session reaches the server. `null` means the todo has not synced yet. */
export type DescriptionTransport = {
  /** Changes stored after `after`, oldest first; at most one page. */
  pull: (
    after: number,
  ) => Promise<Array<{ sequence: number; data: Uint8Array }> | null>
  /** Appends changes in order and returns each one's sequence. */
  push: (changes: Array<Uint8Array>) => Promise<Array<number> | null>
}

/** Where this device keeps the document between visits. */
export type DescriptionStorage = {
  load: () => Promise<Uint8Array | undefined>
  save: (doc: Uint8Array) => Promise<void>
}

export type DescriptionStatus = {
  /** Edits on this device the server does not have yet. */
  pending: boolean
  saving: boolean
  error: string
}

const TIMEOUT_MS = 15_000

/**
 * One todo's description: an Automerge document kept on this device and
 * synchronised as an append-only change log, following Notes' note bodies.
 * The device always pulls before it pushes and uploads only changes the
 * server lacks; the server deduplicates retries by hash.
 */
export async function openDescription({
  seed,
  storage,
  transport,
}: {
  /** Built by `seedDocument`; identical on every device. */
  seed: A.Doc<DescriptionDoc>
  storage: DescriptionStorage
  transport: DescriptionTransport
}) {
  await loadAutomerge()
  const saved = await storage.load()
  // Loading picks a fresh random actor: only the seed shares one across devices.
  const handle = createHandle(A.load<DescriptionDoc>(saved ?? A.save(seed)))
  // What the server is known to have: everything pulled or pushed so far.
  let remote = A.init<DescriptionDoc>()
  let sequence = 0
  let running = false
  let again = false
  let stopped = false
  let failures = 0
  let syncTimer: ReturnType<typeof setTimeout> | undefined
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  let status: DescriptionStatus = { pending: true, saving: false, error: '' }
  const listeners = new Set<(status: DescriptionStatus) => void>()
  const setStatus = (next: Partial<DescriptionStatus>) => {
    status = { ...status, ...next }
    for (const listener of listeners) listener(status)
  }
  const hasPendingChanges = () => {
    const local = A.getHeads(handle.doc())
    const synced = A.getHeads(remote)
    return (
      local.length !== synced.length ||
      local.some((head) => !synced.includes(head))
    )
  }
  async function request<T>(promise: Promise<T>): Promise<T> {
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () =>
              reject(
                new Error('Waiting for a connection; saved on this device.'),
              ),
            TIMEOUT_MS,
          )
        }),
      ])
    } finally {
      clearTimeout(timeout)
    }
  }
  const persist = () => {
    clearTimeout(saveTimer)
    saveTimer = undefined
    return storage.save(A.save(handle.doc()))
  }
  function schedule(delay = 400) {
    if (stopped) return
    if (running) {
      again = true
      return
    }
    clearTimeout(syncTimer)
    syncTimer = setTimeout(() => void sync(), delay)
  }
  async function sync() {
    if (stopped || running) return
    running = true
    try {
      while (true) {
        const rows = await request(transport.pull(sequence))
        if (stopped) return
        if (rows === null) return // Not on the server yet; retried on the next poke.
        if (!rows.length) break
        const changes = rows.map((row) => row.data)
        remote = A.applyChanges(remote, changes)[0]
        handle.apply(changes)
        sequence = rows[rows.length - 1].sequence
      }
      const changes = A.getChanges(remote, handle.doc())
      if (changes.length) {
        setStatus({ saving: true })
        const sequences = await request(transport.push(changes))
        if (stopped || sequences === null) return
        remote = A.applyChanges(remote, changes)[0]
        // Exactly the next sequences: nothing new arrived in between.
        if (sequences.every((value, index) => value === sequence + 1 + index))
          sequence += sequences.length
        else again = true
      }
      failures = 0
      setStatus({ pending: hasPendingChanges(), error: '' })
    } catch (error) {
      failures += 1
      again = true
      setStatus({
        error: error instanceof Error ? error.message : String(error),
      })
    } finally {
      running = false
      if (!again || status.error) setStatus({ saving: false })
      if (again && !stopped) {
        again = false
        schedule(status.error ? Math.min(30_000, 1500 * 2 ** failures) : 400)
      }
    }
  }
  const changed = () => {
    setStatus({ pending: hasPendingChanges() })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void persist(), 300)
    if (status.pending) schedule()
  }
  handle.on('change', changed)
  await persist()
  schedule(0)
  return {
    handle,
    getStatus: () => status,
    onStatus(listener: (status: DescriptionStatus) => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    /** The server or connection changed: pull and push now. */
    poke() {
      failures = 0
      schedule(0)
    },
    async close() {
      if (stopped) return
      stopped = true
      clearTimeout(syncTimer)
      handle.off('change', changed)
      listeners.clear()
      await persist()
    },
  }
}
export type DescriptionSession = Awaited<ReturnType<typeof openDescription>>
