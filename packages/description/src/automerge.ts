import * as A from '@automerge/automerge/slim'
import { automergeWasmBase64 } from '@automerge/automerge/automerge.wasm.base64'
import { Extension } from '@tiptap/core'
import { Schema } from '@tiptap/pm/model'
import {
  SchemaAdapter,
  init,
  pmDocFromSpans,
  pmNodeToSpans,
} from '@automerge/prosemirror'
import type { MappedSchemaSpec } from '@automerge/prosemirror'

export type DescriptionDoc = { body: string }

let wasm: Promise<void> | undefined
/**
 * The slim build with inlined WASM loads the same way under Vite and inside
 * the mobile app's DOM component, neither of which can import `.wasm` files.
 */
export function loadAutomerge() {
  wasm ??= A.initializeBase64Wasm(automergeWasmBase64)
  return wasm
}

type ChangeEvent = {
  doc: A.Doc<DescriptionDoc>
  patches: Array<A.Patch>
  patchInfo: A.PatchInfo<DescriptionDoc>
}

/**
 * The part of automerge-repo's DocHandle that the ProseMirror binding uses.
 * Local edits go through `change`; changes pulled from the server through
 * `apply`. Both notify listeners with the patches they produced.
 */
export function createHandle(initial: A.Doc<DescriptionDoc>) {
  let doc = initial
  const listeners = new Set<(event: ChangeEvent) => void>()
  const patchCallback: A.PatchCallback<DescriptionDoc> = (patches, info) => {
    doc = info.after
    for (const listener of listeners)
      listener({ doc: info.after, patches, patchInfo: info })
  }
  return {
    doc: () => doc,
    change(fn: A.ChangeFn<DescriptionDoc>) {
      doc = A.change(doc, { patchCallback }, fn)
    },
    apply(changes: Array<Uint8Array>) {
      doc = A.applyChanges(doc, changes, { patchCallback })[0]
    },
    on(_event: 'change', listener: (event: ChangeEvent) => void) {
      listeners.add(listener)
    },
    off(_event: 'change', listener: (event: ChangeEvent) => void) {
      listeners.delete(listener)
    },
  }
}
export type DescriptionHandle = ReturnType<typeof createHandle>

/** Map every installed editor node/mark, including its attributes. */
export function editorAdapter(schema: Schema) {
  const spec: MappedSchemaSpec = { nodes: {}, marks: {} }
  schema.spec.nodes.forEach((name, node) => {
    spec.nodes[name] = { ...node }
    if (name !== 'doc' && name !== 'text') {
      spec.nodes[name].automerge = {
        block: name,
        // Only inline atoms belong inside the current text block.
        isEmbed: schema.nodes[name].isLeaf && schema.nodes[name].isInline,
        attrParsers: {
          fromProsemirror: (pmNode) =>
            Object.fromEntries(
              Object.entries(pmNode.attrs)
                .filter(
                  ([key]) =>
                    !['isAmgBlock', 'unknownAttrs', 'unknownBlock'].includes(
                      key,
                    ),
                )
                .map(([key, value]) => [
                  key,
                  typeof value === 'string'
                    ? new A.ImmutableString(value)
                    : value,
                ]),
            ),
          fromAutomerge: (block) =>
            Object.fromEntries(
              Object.entries(block.attrs).map(([key, value]) => [
                key,
                A.isImmutableString(value) ? value.toString() : value,
              ]),
            ),
        },
      }
    }
  })
  schema.spec.marks.forEach((name, mark) => {
    spec.marks![name] = {
      ...mark,
      automerge: {
        markName: name,
        parsers: {
          fromProsemirror: (pmMark) => JSON.stringify(pmMark.attrs),
          fromAutomerge: (value) =>
            typeof value === 'string' ? JSON.parse(value) : {},
        },
      },
    }
  })
  spec.nodes.unknownBlock = {
    group: 'block',
    content: 'block+',
    automerge: { unknownBlock: true },
    toDOM: () => ['div', { 'data-unknown-block': 'true' }, 0],
  }
  const adapter = new SchemaAdapter(spec)
  // Containers need explicit block markers: implicit table rows otherwise
  // collapse together, and list/container attributes can disappear.
  let nodes = adapter.schema.spec.nodes
  nodes.forEach((name, node) => {
    if (name !== 'doc' && name !== 'text')
      nodes = nodes.update(name, {
        ...node,
        attrs: { ...node.attrs, isAmgBlock: { default: true } },
      })
  })
  const mapped = new Schema({ nodes, marks: adapter.schema.spec.marks })
  adapter.schema = mapped
  adapter.nodeMappings = adapter.nodeMappings.map((mapping) => ({
    ...mapping,
    content: mapped.nodes[mapping.content.name],
    outer: mapping.outer ? mapped.nodes[mapping.outer.name] : null,
  }))
  adapter.markMappings = adapter.markMappings.map((mapping) => ({
    ...mapping,
    prosemirrorMark: mapped.marks[mapping.prosemirrorMark.name],
  }))
  adapter.unknownBlock = mapped.nodes.unknownBlock
  adapter.unknownLeaf = mapped.nodes.unknownLeaf
  adapter.unknownMark = mapped.marks.unknownMark
  return adapter
}

/**
 * The first change of every description, built from the plain-text
 * description it had before the editor existed (usually empty). Every device
 * builds identical bytes from the same text, so the server keeps one copy.
 * The actor is derived from the text: if two devices ever start from
 * different text, their histories merge instead of colliding.
 */
export async function seedDocument(adapter: SchemaAdapter, text: string) {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)),
  )
  const actor = Array.from(digest.slice(0, 16), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  const lines = text.trim() ? text.trim().split(/\r?\n/) : ['']
  const pm = adapter.schema.nodeFromJSON({
    type: 'doc',
    content: lines.map((line) =>
      line
        ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
        : { type: 'paragraph' },
    ),
  })
  return A.change(A.init<DescriptionDoc>({ actor }), { time: 0 }, (draft) => {
    draft.body = ''
    A.updateSpans(draft, ['body'], pmNodeToSpans(adapter, pm))
  })
}

export function automergeExtension(handle: DescriptionHandle) {
  let binding: ReturnType<typeof init>
  return Extension.create({
    name: 'automerge',
    onBeforeCreate() {
      binding = init(
        handle as unknown as Parameters<typeof init>[0],
        ['body'],
        { schemaAdapter: editorAdapter(this.editor.schema) },
      )
      this.editor.schema = binding.schema
      // Extension input rules and node views must use the same node/mark types
      // as the document. ProseMirror compares schema types by identity.
      this.editor.extensionManager.schema = binding.schema
      this.editor.options.content = binding.pmDoc.toJSON()
    },
    addProseMirrorPlugins() {
      return [binding.plugin]
    },
  })
}

/** The description as plain text, one line per block. */
export function plainText(adapter: SchemaAdapter, doc: A.Doc<DescriptionDoc>) {
  const node = pmDocFromSpans(adapter, A.spans(doc, ['body']))
  return node.textBetween(0, node.content.size, '\n', ' ').trim()
}

export { A }
