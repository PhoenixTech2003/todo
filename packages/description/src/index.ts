import { getSchema } from '@tiptap/core'
import {
  A,
  editorAdapter,
  loadAutomerge,
  plainText,
  seedDocument,
} from './automerge'
import { descriptionExtensions } from './extensions'

export {
  automergeExtension,
  editorAdapter,
  loadAutomerge,
  plainText,
  seedDocument,
} from './automerge'
export type { DescriptionDoc, DescriptionHandle } from './automerge'
export { openDescription } from './document'
export type {
  DescriptionSession,
  DescriptionStatus,
  DescriptionStorage,
  DescriptionTransport,
} from './document'
export { descriptionExtensions } from './extensions'

let adapter: ReturnType<typeof editorAdapter> | undefined
/** The adapter for the installed extensions, built once. */
export function descriptionAdapter() {
  adapter ??= editorAdapter(getSchema(descriptionExtensions))
  return adapter
}

/** The seed for a todo whose old plain-text description was `text`. */
export async function descriptionSeed(text: string) {
  await loadAutomerge()
  return seedDocument(descriptionAdapter(), text)
}

/** A saved document's text, for previews. Automerge must be loaded. */
export function descriptionText(doc: Uint8Array) {
  return plainText(descriptionAdapter(), A.load(doc))
}
