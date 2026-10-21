// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { act, render, waitFor } from '@testing-library/react'
import { Editor } from '@tiptap/core'
import { A, createHandle } from './automerge'
import { DescriptionEditor } from './editor'
import { descriptionAdapter, descriptionSeed, plainText } from './index'
import { automergeExtension, descriptionExtensions } from './index'

describe('description editor', () => {
  it('renders the seeded document with its toolbar', async () => {
    const handle = createHandle(await descriptionSeed('Pick up the keys'))
    const view = render(<DescriptionEditor handle={handle} />)
    await waitFor(() =>
      expect(view.container.querySelector('.tiptap')?.textContent).toBe(
        'Pick up the keys',
      ),
    )
    expect(view.getByRole('toolbar', { name: 'Formatting' })).toBeTruthy()
    view.unmount()
  })

  it('writes edits and formatting into the Automerge document', async () => {
    const handle = createHandle(await descriptionSeed(''))
    const editor = new Editor({
      extensions: [...descriptionExtensions, automergeExtension(handle)],
    })
    act(() => {
      editor.chain().focus().insertContent('Call the bank').run()
      editor.chain().focus().toggleTaskList().run()
    })
    expect(plainText(descriptionAdapter(), handle.doc())).toBe('Call the bank')
    const blocks = A.spans(handle.doc(), ['body']).flatMap((span) =>
      span.type === 'block' ? [String(span.value.type)] : [],
    )
    expect(blocks).toContain('taskItem')
    editor.destroy()
  })
})
