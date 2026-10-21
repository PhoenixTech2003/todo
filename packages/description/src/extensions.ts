import StarterKit from '@tiptap/starter-kit'
import { CharacterCount, Focus, Placeholder } from '@tiptap/extensions'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Color, TextStyle } from '@tiptap/extension-text-style'
import { TableKit } from '@tiptap/extension-table'
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'
import Highlight from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import Typography from '@tiptap/extension-typography'
import { Extension, textblockTypeInputRule } from '@tiptap/core'
import { common, createLowlight } from 'lowlight'
import type { ChainedCommands } from '@tiptap/core'

const lowlight = createLowlight(common)

const MarkdownShortcuts = Extension.create({
  name: 'markdownShortcuts',
  addInputRules() {
    return [
      // The todo title owns H1; a single # starts the largest body heading.
      textblockTypeInputRule({
        find: /^#\s$/,
        type: this.editor.schema.nodes.heading,
        getAttributes: { level: 2 },
      }),
    ]
  },
})

export const CODE_LANGUAGES = [
  { value: 'plaintext', label: 'Plain text' },
  { value: 'bash', label: 'Shell' },
  { value: 'json', label: 'JSON' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'xml', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'sql', label: 'SQL' },
  { value: 'python', label: 'Python' },
] as const

// CSS variables, so coloured text follows the light or dark theme.
export const TEXT_COLOURS = [
  { value: '', label: 'Default' },
  { value: 'var(--text-blue)', label: 'Blue' },
  { value: 'var(--text-red)', label: 'Red' },
  { value: 'var(--text-green)', label: 'Green' },
  { value: 'var(--text-ochre)', label: 'Ochre' },
  { value: 'var(--text-grey)', label: 'Grey' },
] as const

type TableAction = {
  label: string
  command: (chain: ChainedCommands) => ChainedCommands
}

export const TABLE_ACTION_GROUPS: Array<Array<TableAction>> = [
  [
    { label: 'Row above', command: (chain) => chain.addRowBefore() },
    { label: 'Row below', command: (chain) => chain.addRowAfter() },
    { label: 'Delete row', command: (chain) => chain.deleteRow() },
  ],
  [
    { label: 'Column left', command: (chain) => chain.addColumnBefore() },
    { label: 'Column right', command: (chain) => chain.addColumnAfter() },
    { label: 'Delete column', command: (chain) => chain.deleteColumn() },
  ],
  [
    { label: 'Header row', command: (chain) => chain.toggleHeaderRow() },
    { label: 'Merge or split', command: (chain) => chain.mergeOrSplit() },
    { label: 'Delete table', command: (chain) => chain.deleteTable() },
  ],
]

/**
 * Everything a description can contain: the Notes editor without pictures,
 * video and emoji. The schema is part of the synced document format, so
 * web and mobile must install exactly this list.
 */
export const descriptionExtensions = [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    // Replaced below by the highlighting version.
    codeBlock: false,
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: 'https',
      HTMLAttributes: { rel: 'noreferrer noopener', target: '_blank' },
    },
  }),
  MarkdownShortcuts,
  CodeBlockLowlight.configure({ lowlight, defaultLanguage: 'plaintext' }),
  TaskList,
  TaskItem.configure({ nested: true }),
  TableKit.configure({ table: { resizable: true } }),
  TextStyle,
  Color,
  Highlight,
  Subscript,
  Superscript,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Typography,
  Placeholder.configure({
    placeholder: ({ editor }) => (editor.isEmpty ? 'Add a description…' : ''),
  }),
  // Marks the block the cursor is in, so the margin can point at it.
  Focus.configure({ className: 'has-focus', mode: 'shallowest' }),
  CharacterCount,
]
