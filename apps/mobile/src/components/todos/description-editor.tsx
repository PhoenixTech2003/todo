'use dom'

import '@todo/description/editor.css'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Base64 } from 'convex/values'
import {
  descriptionSeed,
  descriptionText,
  openDescription,
} from '@todo/description'
import { DescriptionEditor as Editor } from '@todo/description/editor'
import type { DOMProps } from 'expo/dom'
import type { DescriptionSession } from '@todo/description'

type Change = { sequence: number; data: string }

/**
 * The Notes-style description editor, running in a web view: Hermes has no
 * WebAssembly, which Automerge needs. The page owns the document and its
 * merging; the app lends it the network and storage through these actions,
 * with bytes passed as base64.
 */
export default function DescriptionEditor({
  legacy,
  head,
  online,
  dark,
  colors,
  load,
  save,
  pull,
  push,
}: {
  /** The plain-text description from before the editor; seeds the document. */
  legacy: string
  /** The server's latest change sequence; a new value means pull now. */
  head: number | null
  online: boolean
  dark: boolean
  /** CSS variables for the editor, from the app's palette. */
  colors: Record<string, string>
  load: () => Promise<string | null>
  /** Keeps the document and a plain-text excerpt for the todo screen. */
  save: (doc: string, excerpt: string) => Promise<void>
  pull: (after: number) => Promise<Array<Change> | null>
  push: (changes: Array<string>) => Promise<Array<number> | null>
  dom?: DOMProps
}) {
  const [session, setSession] = useState<DescriptionSession>()
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let opened: DescriptionSession | undefined
    ;(async () => {
      const value = await openDescription({
        seed: await descriptionSeed(legacy),
        storage: {
          load: async () => {
            const saved = await load()
            return saved ? Base64.toByteArray(saved) : undefined
          },
          save: (doc) =>
            save(Base64.fromByteArray(doc), descriptionText(doc).slice(0, 280)),
        },
        transport: {
          pull: async (after) =>
            (await pull(after))?.map((row) => ({
              sequence: row.sequence,
              data: Base64.toByteArray(row.data),
            })) ?? null,
          push: (changes) =>
            push(changes.map((change) => Base64.fromByteArray(change))),
        },
      })
      opened = value
      if (active) setSession(value)
      else void value.close()
    })().catch((cause: unknown) => active && setError(String(cause)))
    return () => {
      active = false
      void opened?.close()
    }
    // The actions are stable bridges; the document opens once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (online) session?.poke()
  }, [session, head, online])

  return (
    <div
      data-theme={dark ? 'dark' : 'light'}
      style={{
        ...colors,
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
      }}
    >
      <style>{`
        html, body { margin: 0; overflow: hidden; background: ${colors['--card']}; }
        body {
          color: ${colors['--foreground']};
          font-family: -apple-system, system-ui, 'Segoe UI', Roboto, sans-serif;
          -webkit-tap-highlight-color: transparent;
        }
      `}</style>
      {error ? (
        <p
          role="alert"
          style={{ padding: '0 16px', color: colors['--destructive'] }}
        >
          The description could not be opened. {error}
        </p>
      ) : session ? (
        <>
          <Status session={session} online={online} />
          <Editor handle={session.handle} layout="dock" />
        </>
      ) : null}
    </div>
  )
}

function Status({
  session,
  online,
}: {
  session: DescriptionSession
  online: boolean
}) {
  const status = useSyncExternalStore(session.onStatus, session.getStatus)
  const label = !online
    ? 'Saved on this device'
    : status.error
      ? 'Saved on this device · sync needs attention'
      : status.pending || status.saving
        ? 'Saved locally · syncing…'
        : 'Synced'
  return (
    <p
      role="status"
      style={{
        margin: 0,
        padding: '10px 16px 4px',
        fontSize: 11,
        textAlign: 'right',
        color: 'var(--muted-foreground)',
      }}
    >
      {label}
    </p>
  )
}
