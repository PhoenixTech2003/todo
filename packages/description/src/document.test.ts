import { describe, expect, it } from 'vitest'
import * as A from '@automerge/automerge/slim'
import { pmNodeToSpans } from '@automerge/prosemirror'
import {
  descriptionAdapter,
  descriptionSeed,
  openDescription,
  plainText,
} from './index'
import type { DescriptionStorage, DescriptionTransport } from './index'

/** The Convex change log, with hash deduplication like the real mutation. */
function server() {
  const rows: Array<{ sequence: number; data: Uint8Array; hash: string }> = []
  let synced = true
  const hash = (data: Uint8Array) => Array.from(data).join(',')
  const transport: DescriptionTransport = {
    pull: async (after) =>
      synced ? rows.filter((row) => row.sequence > after) : null,
    push: async (changes) => {
      if (!synced) return null
      return changes.map((data) => {
        const existing = rows.find((row) => row.hash === hash(data))
        if (existing) return existing.sequence
        rows.push({ sequence: rows.length + 1, data, hash: hash(data) })
        return rows.length
      })
    },
  }
  return {
    rows,
    transport,
    setSynced: (value: boolean) => (synced = value),
  }
}

function memory(): DescriptionStorage & { bytes?: Uint8Array } {
  const store: DescriptionStorage & { bytes?: Uint8Array } = {
    load: async () => store.bytes,
    save: async (doc) => {
      store.bytes = doc
    },
  }
  return store
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 600))

function write(
  session: Awaited<ReturnType<typeof openDescription>>,
  text: string,
) {
  const adapter = descriptionAdapter()
  const current = plainText(adapter, session.handle.doc())
  const lines = [current, text].filter(Boolean)
  const node = adapter.schema.nodeFromJSON({
    type: 'doc',
    content: lines.map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line }],
    })),
  })
  session.handle.change((draft) =>
    A.updateSpans(draft, ['body'], pmNodeToSpans(adapter, node)),
  )
}

describe('description documents', () => {
  it('builds identical seed bytes from the same text', async () => {
    const one = A.getAllChanges(await descriptionSeed('Buy milk'))
    const two = A.getAllChanges(await descriptionSeed('Buy milk'))
    expect(one).toEqual(two)
    expect(
      plainText(descriptionAdapter(), await descriptionSeed('Line 1\nLine 2')),
    ).toBe('Line 1\nLine 2')
  })

  it('merges offline edits from two devices and stores the seed once', async () => {
    const remote = server()
    remote.setSynced(false)
    const phone = await openDescription({
      seed: await descriptionSeed('Old note'),
      storage: memory(),
      transport: remote.transport,
    })
    const laptop = await openDescription({
      seed: await descriptionSeed('Old note'),
      storage: memory(),
      transport: remote.transport,
    })
    write(phone, 'From the phone')
    write(laptop, 'From the laptop')
    await settle()
    expect(remote.rows).toHaveLength(0)

    remote.setSynced(true)
    phone.poke()
    await settle()
    laptop.poke()
    await settle()
    phone.poke()
    await settle()

    const adapter = descriptionAdapter()
    const text = plainText(adapter, phone.handle.doc())
    expect(text).toBe(plainText(adapter, laptop.handle.doc()))
    expect(text).toContain('Old note')
    expect(text).toContain('From the phone')
    expect(text).toContain('From the laptop')
    expect(text.match(/Old note/g)).toHaveLength(1)
    expect(phone.getStatus().pending).toBe(false)
    await phone.close()
    await laptop.close()
  })

  it('reopens from this device after a restart', async () => {
    const remote = server()
    remote.setSynced(false)
    const storage = memory()
    const first = await openDescription({
      seed: await descriptionSeed(''),
      storage,
      transport: remote.transport,
    })
    write(first, 'Written offline')
    await first.close()
    const second = await openDescription({
      seed: await descriptionSeed(''),
      storage,
      transport: remote.transport,
    })
    expect(plainText(descriptionAdapter(), second.handle.doc())).toBe(
      'Written offline',
    )
    await second.close()
  })
})
