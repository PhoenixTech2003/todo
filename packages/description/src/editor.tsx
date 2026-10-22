import { Fragment, useState } from 'react'
import { Extension } from '@tiptap/core'
import { Markdown } from '@tiptap/markdown'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { BubbleMenu, FloatingMenu } from '@tiptap/react/menus'
import {
  AlignCenterIcon,
  AlignJustifyIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BaselineIcon,
  BoldIcon,
  ChevronDownIcon,
  CodeIcon,
  Heading2Icon,
  HighlighterIcon,
  ItalicIcon,
  Link2Icon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  MinusIcon,
  QuoteIcon,
  Redo2Icon,
  RemoveFormattingIcon,
  SlidersHorizontalIcon,
  SquareCodeIcon,
  StrikethroughIcon,
  SubscriptIcon,
  SuperscriptIcon,
  TableIcon,
  UnderlineIcon,
  Undo2Icon,
  UnlinkIcon,
  XIcon,
} from 'lucide-react'
import { automergeExtension } from './automerge'
import {
  CODE_LANGUAGES,
  TABLE_ACTION_GROUPS,
  TEXT_COLOURS,
  descriptionExtensions,
} from './extensions'
import type { Editor } from '@tiptap/react'
import type { ReactNode } from 'react'
import type { DescriptionHandle } from './automerge'

type Rail = 'colour' | 'link' | null

/**
 * The description editor: the Notes editor's toolbar, rails, bubble and
 * floating menus over a synced Automerge document. Plain elements styled by
 * `editor.css`, so the web app and the mobile app's DOM component share it;
 * each host supplies the colour variables.
 */
export function DescriptionEditor({
  handle,
  /** Keeps the toolbar under a host header while the page scrolls. */
  stickyTop = 0,
  /** `dock` is the phone layout: the tools ride above the keyboard. */
  layout = 'toolbar',
}: {
  handle: DescriptionHandle
  stickyTop?: number
  layout?: 'toolbar' | 'dock'
}) {
  const [rail, setRail] = useState<Rail>(null)
  const editor = useEditor(
    {
      extensions: [
        ...descriptionExtensions,
        automergeExtension(handle),
        Markdown,
        Extension.create({
          name: 'descriptionShortcuts',
          addKeyboardShortcuts: () => ({
            'Mod-k': ({ editor: active }) => {
              if (active.state.selection.empty) return false
              setRail('link')
              return true
            },
            // A space typed straight after a link ends the link.
            Space: ({ editor: active }) => {
              const { $from, empty } = active.state.selection
              if (!empty) return false
              const linkBefore = $from.nodeBefore?.marks.find(
                (mark) => mark.type.name === 'link',
              )
              if (!linkBefore) return false
              if ($from.nodeAfter?.marks.some((mark) => mark.eq(linkBefore)))
                return false
              return active.chain().unsetMark('link').insertContent(' ').run()
            },
          }),
        }),
      ],
      immediatelyRender: false,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes: {
          class: 'tiptap',
          'aria-label': 'Description',
          'aria-multiline': 'true',
        },
      },
    },
    [handle],
  )
  if (!editor) return <div className="de-root de-loading" aria-busy="true" />
  if (layout === 'dock')
    return <Dock editor={editor} rail={rail} setRail={setRail} />
  return (
    <Surface
      editor={editor}
      rail={rail}
      setRail={setRail}
      stickyTop={stickyTop}
    />
  )
}

/** What the tools show: which marks and blocks are on, and what can apply. */
function toolState(ed: Editor) {
  return {
    bold: ed.isActive('bold'),
    italic: ed.isActive('italic'),
    underline: ed.isActive('underline'),
    strike: ed.isActive('strike'),
    code: ed.isActive('code'),
    highlight: ed.isActive('highlight'),
    subscript: ed.isActive('subscript'),
    superscript: ed.isActive('superscript'),
    link: ed.isActive('link'),
    bulletList: ed.isActive('bulletList'),
    orderedList: ed.isActive('orderedList'),
    taskList: ed.isActive('taskList'),
    blockquote: ed.isActive('blockquote'),
    codeBlock: ed.isActive('codeBlock'),
    table: ed.isActive('table'),
    block: ed.isActive('heading', { level: 2 })
      ? 'h2'
      : ed.isActive('heading', { level: 3 })
        ? 'h3'
        : ed.isActive('heading', { level: 4 })
          ? 'h4'
          : 'p',
    align: (['center', 'right', 'justify'] as const).find((a) =>
      ed.isActive({ textAlign: a }),
    ),
    colour: (ed.getAttributes('textStyle').color as string | undefined) ?? '',
    language:
      (ed.getAttributes('codeBlock').language as string | undefined) ??
      'plaintext',
    hasTextSelection: !ed.state.selection.empty,
    canInlineMarks: ed.can().chain().focus().toggleBold().run(),
    canSetLink: ed
      .can()
      .chain()
      .focus()
      .setLink({ href: 'https://example.com' })
      .run(),
    canSetParagraph: ed.can().chain().focus().setParagraph().run(),
    canSetH2: ed.can().chain().focus().setHeading({ level: 2 }).run(),
    canSetH3: ed.can().chain().focus().setHeading({ level: 3 }).run(),
    canSetH4: ed.can().chain().focus().setHeading({ level: 4 }).run(),
    canBulletList: ed.can().chain().focus().toggleBulletList().run(),
    canOrderedList: ed.can().chain().focus().toggleOrderedList().run(),
    canTaskList: ed.can().chain().focus().toggleTaskList().run(),
    canBlockquote: ed.can().chain().focus().toggleBlockquote().run(),
    canCodeBlock: ed.can().chain().focus().toggleCodeBlock().run(),
    canAlign: ed.can().chain().focus().setTextAlign('left').run(),
    canInsertTable: ed
      .can()
      .chain()
      .focus()
      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
      .run(),
    canInsertRule: ed.can().chain().focus().setHorizontalRule().run(),
    canUndo: ed.can().undo(),
    canRedo: ed.can().redo(),
    words: ed.storage.characterCount.words() as number,
  }
}

type ToolState = ReturnType<typeof toolState>

function setBlockOf(editor: Editor, value: string) {
  const chain = editor.chain().focus()
  if (value === 'p') chain.setParagraph().run()
  else chain.setHeading({ level: Number(value.slice(1)) as 2 | 3 | 4 }).run()
}

const insertTableIn = (editor: Editor) =>
  editor
    .chain()
    .focus()
    .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
    .run()

function Surface({
  editor,
  rail,
  setRail,
  stickyTop,
}: {
  editor: Editor
  rail: Rail
  setRail: (rail: Rail) => void
  stickyTop: number
}) {
  const [moreToolsOpen, setMoreToolsOpen] = useState(false)
  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => toolState(ed),
  })

  const openRail = (next: Rail) => {
    setMoreToolsOpen(false)
    setRail(rail === next ? null : next)
  }
  const setBlock = (value: string) => setBlockOf(editor, value)
  const insertTable = () => insertTableIn(editor)

  return (
    <div className="de-root">
      <div className="de-bar" style={{ top: stickyTop }}>
        <div className="de-toolbar" role="toolbar" aria-label="Formatting">
          <select
            className="de-select"
            value={state.block}
            onChange={(event) => setBlock(event.target.value)}
            aria-label="Text style"
          >
            <option
              value="p"
              disabled={state.block !== 'p' && !state.canSetParagraph}
            >
              Body text
            </option>
            <option
              value="h2"
              disabled={state.block !== 'h2' && !state.canSetH2}
            >
              Heading
            </option>
            <option
              value="h3"
              disabled={state.block !== 'h3' && !state.canSetH3}
            >
              Subheading
            </option>
            <option
              value="h4"
              disabled={state.block !== 'h4' && !state.canSetH4}
            >
              Small heading
            </option>
          </select>
          <ToolDivider />
          <ToolButton
            label="Bold"
            active={state.bold}
            disabled={!state.canInlineMarks}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <BoldIcon />
          </ToolButton>
          <ToolButton
            label="Italic"
            active={state.italic}
            disabled={!state.canInlineMarks}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <ItalicIcon />
          </ToolButton>
          <ToolButton
            label="Link"
            active={state.link || rail === 'link'}
            disabled={
              !state.hasTextSelection || (!state.canSetLink && !state.link)
            }
            onClick={() => openRail('link')}
          >
            <Link2Icon />
          </ToolButton>
          <ToolDivider />
          <ToolButton
            label="Bulleted list"
            active={state.bulletList}
            disabled={!state.canBulletList}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <ListIcon />
          </ToolButton>
          <ToolButton
            label="Numbered list"
            active={state.orderedList}
            disabled={!state.canOrderedList}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrderedIcon />
          </ToolButton>
          <ToolButton
            label="Checklist"
            active={state.taskList}
            disabled={!state.canTaskList}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
          >
            <ListTodoIcon />
          </ToolButton>
          <ToolButton
            label="Quote"
            active={state.blockquote}
            disabled={!state.canBlockquote}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <QuoteIcon />
          </ToolButton>
          <ToolButton
            label={state.table ? 'Table tools open' : 'Insert table'}
            active={state.table}
            disabled={!state.table && !state.canInsertTable}
            onClick={() => {
              if (!state.table) insertTable()
            }}
          >
            <TableIcon />
          </ToolButton>
          <ToolDivider />
          <div className="de-end">
            <ToolButton
              label="More formatting"
              active={moreToolsOpen}
              onClick={() => {
                setRail(null)
                setMoreToolsOpen((open) => !open)
              }}
            >
              <SlidersHorizontalIcon />
            </ToolButton>
            <ToolButton
              label="Undo"
              disabled={!state.canUndo}
              onClick={() => editor.chain().focus().undo().run()}
            >
              <Undo2Icon />
            </ToolButton>
            <ToolButton
              label="Redo"
              disabled={!state.canRedo}
              onClick={() => editor.chain().focus().redo().run()}
            >
              <Redo2Icon />
            </ToolButton>
          </div>
        </div>

        {moreToolsOpen && (
          <div
            className="de-toolbar de-rail"
            role="toolbar"
            aria-label="More formatting"
          >
            <ToolButton
              label="Underline"
              active={state.underline}
              disabled={!state.canInlineMarks}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon />
            </ToolButton>
            <ToolButton
              label="Strikethrough"
              active={state.strike}
              disabled={!state.canInlineMarks}
              onClick={() => editor.chain().focus().toggleStrike().run()}
            >
              <StrikethroughIcon />
            </ToolButton>
            <ToolButton
              label="Inline code"
              active={state.code}
              disabled={!state.canInlineMarks}
              onClick={() => editor.chain().focus().toggleCode().run()}
            >
              <CodeIcon />
            </ToolButton>
            <ToolButton
              label="Highlight"
              active={state.highlight}
              disabled={!state.canInlineMarks}
              onClick={() => editor.chain().focus().toggleHighlight().run()}
            >
              <HighlighterIcon />
            </ToolButton>
            <ToolButton
              label="Superscript"
              active={state.superscript}
              disabled={!state.canInlineMarks}
              onClick={() => editor.chain().focus().toggleSuperscript().run()}
            >
              <SuperscriptIcon />
            </ToolButton>
            <ToolButton
              label="Subscript"
              active={state.subscript}
              disabled={!state.canInlineMarks}
              onClick={() => editor.chain().focus().toggleSubscript().run()}
            >
              <SubscriptIcon />
            </ToolButton>
            <ToolButton
              label="Text colour"
              active={rail === 'colour' || Boolean(state.colour)}
              disabled={!state.canInlineMarks}
              onClick={() => openRail('colour')}
            >
              <BaselineIcon />
            </ToolButton>
            <ToolButton
              label="Clear formatting"
              onClick={() =>
                editor.chain().focus().unsetAllMarks().clearNodes().run()
              }
            >
              <RemoveFormattingIcon />
            </ToolButton>
            <ToolDivider />
            <ToolButton
              label="Align left"
              active={!state.align}
              disabled={!state.canAlign}
              onClick={() => editor.chain().focus().setTextAlign('left').run()}
            >
              <AlignLeftIcon />
            </ToolButton>
            <ToolButton
              label="Align centre"
              active={state.align === 'center'}
              disabled={!state.canAlign}
              onClick={() =>
                editor.chain().focus().setTextAlign('center').run()
              }
            >
              <AlignCenterIcon />
            </ToolButton>
            <ToolButton
              label="Align right"
              active={state.align === 'right'}
              disabled={!state.canAlign}
              onClick={() => editor.chain().focus().setTextAlign('right').run()}
            >
              <AlignRightIcon />
            </ToolButton>
            <ToolButton
              label="Justify"
              active={state.align === 'justify'}
              disabled={!state.canAlign}
              onClick={() =>
                editor.chain().focus().setTextAlign('justify').run()
              }
            >
              <AlignJustifyIcon />
            </ToolButton>
            <ToolDivider />
            <ToolButton
              label="Code block"
              active={state.codeBlock}
              disabled={!state.canCodeBlock}
              onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            >
              <SquareCodeIcon />
            </ToolButton>
            <ToolButton
              label="Divider"
              disabled={!state.canInsertRule}
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
            >
              <MinusIcon />
            </ToolButton>
          </div>
        )}

        {rail === 'colour' && (
          <ColourRail
            editor={editor}
            current={state.colour}
            onClose={() => setRail(null)}
          />
        )}
        {rail === 'link' && (
          <LinkRail editor={editor} onClose={() => setRail(null)} />
        )}
        {!rail && state.table && <TableRail editor={editor} />}
        {!rail && state.codeBlock && (
          <CodeRail editor={editor} language={state.language} />
        )}
      </div>

      <EditorContent editor={editor} className="de-content" />

      <footer className="de-footer">
        {state.words === 1 ? '1 word' : `${state.words} words`}
      </footer>

      <BubbleMenu
        editor={editor}
        shouldShow={({ editor: ed, from, to }) =>
          rail === null && from !== to && !ed.isActive('codeBlock')
        }
        options={{ placement: 'top', offset: 8 }}
        className="de-menu"
      >
        <ToolButton
          label="Bold"
          active={state.bold}
          disabled={!state.canInlineMarks}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <BoldIcon />
        </ToolButton>
        <ToolButton
          label="Italic"
          active={state.italic}
          disabled={!state.canInlineMarks}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <ItalicIcon />
        </ToolButton>
        <ToolButton
          label="Highlight"
          active={state.highlight}
          disabled={!state.canInlineMarks}
          onClick={() => editor.chain().focus().toggleHighlight().run()}
        >
          <HighlighterIcon />
        </ToolButton>
        <ToolButton
          label="Link"
          active={state.link}
          disabled={
            !state.hasTextSelection || (!state.canSetLink && !state.link)
          }
          onClick={() => openRail('link')}
        >
          <Link2Icon />
        </ToolButton>
        {state.link && (
          <ToolButton
            label="Remove link"
            onClick={() => editor.chain().focus().unsetLink().run()}
          >
            <UnlinkIcon />
          </ToolButton>
        )}
      </BubbleMenu>

      <FloatingMenu
        editor={editor}
        shouldShow={({ editor: ed, state: menuState }) => {
          const { $from, empty } = menuState.selection
          return (
            rail === null &&
            empty &&
            ed.isFocused &&
            $from.parent.type.name === 'paragraph' &&
            $from.parent.content.size === 0 &&
            !ed.isActive('table') &&
            !ed.isActive('codeBlock')
          )
        }}
        options={{ placement: 'left-start', offset: 10 }}
        className="de-menu de-floating"
      >
        <ToolButton
          label="Heading"
          disabled={!state.canSetH2}
          onClick={() => editor.chain().focus().setHeading({ level: 2 }).run()}
        >
          <Heading2Icon />
        </ToolButton>
        <ToolButton
          label="Bulleted list"
          disabled={!state.canBulletList}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <ListIcon />
        </ToolButton>
        <ToolButton
          label="Checklist"
          disabled={!state.canTaskList}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <ListTodoIcon />
        </ToolButton>
        <ToolButton
          label="Quote"
          disabled={!state.canBlockquote}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <QuoteIcon />
        </ToolButton>
        <ToolButton
          label="Table"
          disabled={!state.canInsertTable}
          onClick={insertTable}
        >
          <TableIcon />
        </ToolButton>
      </FloatingMenu>
    </div>
  )
}

/**
 * The phone layout. The document scrolls above a dock that rides the
 * keyboard: the everyday tools sit in one row that never scrolls, and Aa
 * opens the rest as a sheet whose rows wrap to the screen.
 */
function Dock({
  editor,
  rail,
  setRail,
}: {
  editor: Editor
  rail: Rail
  setRail: (rail: Rail) => void
}) {
  const [sheet, setSheet] = useState(false)
  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => toolState(ed),
  })
  const openRail = (next: Rail) => {
    setSheet(false)
    setRail(rail === next ? null : next)
  }
  const quiet = !sheet && !rail

  return (
    <div className="de-root de-docked">
      <div className="de-scroll">
        <EditorContent editor={editor} className="de-content" />
        <footer className="de-footer">
          {state.words === 1 ? '1 word' : `${state.words} words`}
        </footer>
      </div>

      <div className="de-dock">
        {sheet && (
          <FormatSheet
            editor={editor}
            state={state}
            onColour={() => openRail('colour')}
          />
        )}
        {rail === 'colour' && (
          <ColourRail
            editor={editor}
            current={state.colour}
            onClose={() => setRail(null)}
          />
        )}
        {rail === 'link' && (
          <LinkRail editor={editor} onClose={() => setRail(null)} />
        )}
        {quiet && state.table && <TableRail editor={editor} />}
        {quiet && state.codeBlock && (
          <CodeRail editor={editor} language={state.language} />
        )}

        <div className="de-dock-row" role="toolbar" aria-label="Formatting">
          <ToolButton
            label="Text styles and formatting"
            active={sheet}
            onClick={() => {
              setRail(null)
              setSheet((open) => !open)
            }}
          >
            <span className="de-aa" aria-hidden="true">
              Aa
            </span>
          </ToolButton>
          <ToolButton
            label="Checklist"
            active={state.taskList}
            disabled={!state.canTaskList}
            onClick={() => editor.chain().focus().toggleTaskList().run()}
          >
            <ListTodoIcon />
          </ToolButton>
          <ToolButton
            label="Bulleted list"
            active={state.bulletList}
            disabled={!state.canBulletList}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <ListIcon />
          </ToolButton>
          <ToolButton
            label="Link"
            active={state.link || rail === 'link'}
            disabled={
              !state.hasTextSelection || (!state.canSetLink && !state.link)
            }
            onClick={() => openRail('link')}
          >
            <Link2Icon />
          </ToolButton>
          <div className="de-end">
            <ToolButton
              label="Undo"
              disabled={!state.canUndo}
              onClick={() => editor.chain().focus().undo().run()}
            >
              <Undo2Icon />
            </ToolButton>
            <ToolButton
              label="Redo"
              disabled={!state.canRedo}
              onClick={() => editor.chain().focus().redo().run()}
            >
              <Redo2Icon />
            </ToolButton>
            <ToolButton
              label="Hide keyboard"
              onClick={() => {
                setSheet(false)
                setRail(null)
                editor.commands.blur()
              }}
            >
              <ChevronDownIcon />
            </ToolButton>
          </div>
        </div>
      </div>
    </div>
  )
}

const TEXT_STYLES = [
  { value: 'h2', label: 'Heading' },
  { value: 'h3', label: 'Subheading' },
  { value: 'h4', label: 'Small heading' },
  { value: 'p', label: 'Body' },
] as const

/**
 * Everything the dock leaves out, grouped as marks, blocks and alignment.
 * Each text style is set in its own type, so the choice previews itself.
 */
function FormatSheet({
  editor,
  state,
  onColour,
}: {
  editor: Editor
  state: ToolState
  onColour: () => void
}) {
  const canSet = {
    p: state.canSetParagraph,
    h2: state.canSetH2,
    h3: state.canSetH3,
    h4: state.canSetH4,
  }
  const run =
    (command: (chain: ReturnType<Editor['chain']>) => unknown) => () =>
      command(editor.chain().focus())
  return (
    <div className="de-sheet">
      <div className="de-styles" role="group" aria-label="Text style">
        {TEXT_STYLES.map((style) => (
          <button
            key={style.value}
            type="button"
            className={`de-style de-style-${style.value}`}
            aria-pressed={state.block === style.value}
            disabled={state.block !== style.value && !canSet[style.value]}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setBlockOf(editor, style.value)}
          >
            {style.label}
          </button>
        ))}
      </div>
      <div className="de-group" role="group" aria-label="Text formatting">
        <ToolButton
          label="Bold"
          active={state.bold}
          disabled={!state.canInlineMarks}
          onClick={run((c) => c.toggleBold().run())}
        >
          <BoldIcon />
        </ToolButton>
        <ToolButton
          label="Italic"
          active={state.italic}
          disabled={!state.canInlineMarks}
          onClick={run((c) => c.toggleItalic().run())}
        >
          <ItalicIcon />
        </ToolButton>
        <ToolButton
          label="Underline"
          active={state.underline}
          disabled={!state.canInlineMarks}
          onClick={run((c) => c.toggleUnderline().run())}
        >
          <UnderlineIcon />
        </ToolButton>
        <ToolButton
          label="Strikethrough"
          active={state.strike}
          disabled={!state.canInlineMarks}
          onClick={run((c) => c.toggleStrike().run())}
        >
          <StrikethroughIcon />
        </ToolButton>
        <ToolButton
          label="Highlight"
          active={state.highlight}
          disabled={!state.canInlineMarks}
          onClick={run((c) => c.toggleHighlight().run())}
        >
          <HighlighterIcon />
        </ToolButton>
        <ToolButton
          label="Inline code"
          active={state.code}
          disabled={!state.canInlineMarks}
          onClick={run((c) => c.toggleCode().run())}
        >
          <CodeIcon />
        </ToolButton>
        <ToolButton
          label="Superscript"
          active={state.superscript}
          disabled={!state.canInlineMarks}
          onClick={run((c) => c.toggleSuperscript().run())}
        >
          <SuperscriptIcon />
        </ToolButton>
        <ToolButton
          label="Subscript"
          active={state.subscript}
          disabled={!state.canInlineMarks}
          onClick={run((c) => c.toggleSubscript().run())}
        >
          <SubscriptIcon />
        </ToolButton>
      </div>
      <div className="de-group" role="group" aria-label="Blocks">
        <ToolButton
          label="Numbered list"
          active={state.orderedList}
          disabled={!state.canOrderedList}
          onClick={run((c) => c.toggleOrderedList().run())}
        >
          <ListOrderedIcon />
        </ToolButton>
        <ToolButton
          label="Quote"
          active={state.blockquote}
          disabled={!state.canBlockquote}
          onClick={run((c) => c.toggleBlockquote().run())}
        >
          <QuoteIcon />
        </ToolButton>
        <ToolButton
          label="Code block"
          active={state.codeBlock}
          disabled={!state.canCodeBlock}
          onClick={run((c) => c.toggleCodeBlock().run())}
        >
          <SquareCodeIcon />
        </ToolButton>
        <ToolButton
          label={state.table ? 'Table tools open' : 'Insert table'}
          active={state.table}
          disabled={!state.table && !state.canInsertTable}
          onClick={() => {
            if (!state.table) insertTableIn(editor)
          }}
        >
          <TableIcon />
        </ToolButton>
        <ToolButton
          label="Divider"
          disabled={!state.canInsertRule}
          onClick={run((c) => c.setHorizontalRule().run())}
        >
          <MinusIcon />
        </ToolButton>
      </div>
      <div className="de-group" role="group" aria-label="Alignment and colour">
        <ToolButton
          label="Align left"
          active={!state.align}
          disabled={!state.canAlign}
          onClick={run((c) => c.setTextAlign('left').run())}
        >
          <AlignLeftIcon />
        </ToolButton>
        <ToolButton
          label="Align centre"
          active={state.align === 'center'}
          disabled={!state.canAlign}
          onClick={run((c) => c.setTextAlign('center').run())}
        >
          <AlignCenterIcon />
        </ToolButton>
        <ToolButton
          label="Align right"
          active={state.align === 'right'}
          disabled={!state.canAlign}
          onClick={run((c) => c.setTextAlign('right').run())}
        >
          <AlignRightIcon />
        </ToolButton>
        <ToolButton
          label="Justify"
          active={state.align === 'justify'}
          disabled={!state.canAlign}
          onClick={run((c) => c.setTextAlign('justify').run())}
        >
          <AlignJustifyIcon />
        </ToolButton>
        <ToolButton
          label="Text colour"
          active={Boolean(state.colour)}
          disabled={!state.canInlineMarks}
          onClick={onColour}
        >
          <BaselineIcon />
        </ToolButton>
        <ToolButton
          label="Clear formatting"
          onClick={run((c) => c.unsetAllMarks().clearNodes().run())}
        >
          <RemoveFormattingIcon />
        </ToolButton>
      </div>
    </div>
  )
}

/**
 * A labelled icon control. Formatting that can be on or off announces its
 * pressed state; one-off actions like undo are plain buttons.
 */
function ToolButton({
  label,
  onClick,
  active,
  disabled,
  children,
}: {
  label: string
  onClick: () => void
  active?: boolean
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className="de-button"
      // Keeps the selection in the editor while the toolbar is used.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active}
    >
      {children}
    </button>
  )
}

function ToolDivider() {
  return <span className="de-divider" aria-hidden="true" />
}

/* --- Rails: one row under the toolbar for whatever is being done now --- */

function Rail({
  label,
  onClose,
  children,
}: {
  label: string
  onClose?: () => void
  children: ReactNode
}) {
  return (
    <div className="de-rail">
      <span className="de-rail-label">{label}</span>
      {children}
      {onClose && (
        <button
          type="button"
          className="de-button de-close"
          onClick={onClose}
          aria-label="Close"
        >
          <XIcon />
        </button>
      )}
    </div>
  )
}

function ColourRail({
  editor,
  current,
  onClose,
}: {
  editor: Editor
  current: string
  onClose: () => void
}) {
  return (
    <Rail label="Colour" onClose={onClose}>
      {TEXT_COLOURS.map((colour) => (
        <button
          key={colour.label}
          type="button"
          className="de-button"
          aria-label={colour.label}
          title={colour.label}
          aria-pressed={current === colour.value}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            const chain = editor.chain().focus()
            if (colour.value) chain.setColor(colour.value).run()
            else chain.unsetColor().run()
            onClose()
          }}
        >
          <span
            className="de-swatch"
            style={{ backgroundColor: colour.value || 'var(--foreground)' }}
          />
        </button>
      ))}
    </Rail>
  )
}

function LinkRail({
  editor,
  onClose,
}: {
  editor: Editor
  onClose: () => void
}) {
  const [selection] = useState(() => {
    const { from, to } = editor.state.selection
    return { from, to }
  })
  const [href, setHref] = useState<string>(
    () => (editor.getAttributes('link').href as string | undefined) ?? '',
  )
  const apply = () => {
    const url = href.trim()
    editor.chain().focus().setTextSelection(selection).run()
    if (selection.from !== selection.to) {
      if (url)
        editor
          .chain()
          .focus()
          .extendMarkRange('link')
          .setLink({ href: url })
          .run()
      else editor.chain().focus().unsetLink().run()
    }
    onClose()
  }
  return (
    <Rail label="Link" onClose={onClose}>
      <input
        autoFocus
        className="de-input"
        value={href}
        onChange={(event) => setHref(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            apply()
          }
          if (event.key === 'Escape') onClose()
        }}
        placeholder="https://"
        aria-label="Link address"
        inputMode="url"
      />
      <button
        type="button"
        className="de-text-button de-primary"
        onClick={apply}
      >
        Apply
      </button>
      {editor.isActive('link') && (
        <button
          type="button"
          className="de-text-button"
          onClick={() => {
            editor.chain().focus().setTextSelection(selection).unsetLink().run()
            onClose()
          }}
        >
          Remove
        </button>
      )}
    </Rail>
  )
}

function TableRail({ editor }: { editor: Editor }) {
  return (
    <Rail label="Table">
      {TABLE_ACTION_GROUPS.map((group, index) => (
        <Fragment key={group[0].label}>
          {index > 0 && <ToolDivider />}
          {group.map((action) => (
            <button
              key={action.label}
              type="button"
              className="de-text-button"
              onMouseDown={(event) => event.preventDefault()}
              disabled={!action.command(editor.can().chain().focus()).run()}
              onClick={() => action.command(editor.chain().focus()).run()}
            >
              {action.label}
            </button>
          ))}
        </Fragment>
      ))}
    </Rail>
  )
}

function CodeRail({ editor, language }: { editor: Editor; language: string }) {
  return (
    <Rail label="Code">
      <select
        className="de-select"
        value={language}
        onChange={(event) =>
          editor
            .chain()
            .focus()
            .updateAttributes('codeBlock', { language: event.target.value })
            .run()
        }
        aria-label="Code language"
      >
        {CODE_LANGUAGES.map((lang) => (
          <option key={lang.value} value={lang.value}>
            {lang.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="de-text-button"
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
      >
        Back to text
      </button>
    </Rail>
  )
}
