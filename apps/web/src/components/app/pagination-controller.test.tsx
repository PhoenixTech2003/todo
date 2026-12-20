// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { usePages } from '@todo/backend/paging'
import { PaginationController } from './pagination-controller'

function List({
  length,
  filter = '',
  label = 'Tasks',
}: {
  length: number
  filter?: string
  label?: string
}) {
  const page = usePages(
    Array.from({ length }, (_, i) => i + 1),
    { filter },
  )
  return (
    <section>
      <output>{page.visible.join(',')}</output>
      <PaginationController page={page.controls} label={label} />
    </section>
  )
}

afterEach(cleanup)
it('jumps across long lists, clamps after deletion, and resets on a new search', () => {
  const { rerender } = render(<List length={37} />)
  fireEvent.change(screen.getByLabelText('Jump to page of Tasks'), {
    target: { value: '7' },
  })
  expect(screen.getByText('37–37 of 37')).toBeTruthy()
  expect(
    screen.getByLabelText('Next page of Tasks').hasAttribute('disabled'),
  ).toBe(true)
  rerender(<List length={36} />)
  expect(screen.getByText('31,32,33,34,35,36')).toBeTruthy()
  rerender(<List length={37} />)
  expect(screen.getByText('31–36 of 37')).toBeTruthy()
  rerender(<List length={12} filter="work" />)
  expect(screen.getByText('1–6 of 12')).toBeTruthy()
  rerender(<List length={37} />)
  expect(
    screen.getByLabelText('Previous page of Tasks').hasAttribute('disabled'),
  ).toBe(true)
})
it('keeps a separate page for each section', () => {
  render(
    <>
      <List length={13} />
      <List label="Notes" length={10} />
    </>,
  )
  fireEvent.click(screen.getByLabelText('Next page of Tasks'))
  expect(screen.getByText('7–12 of 13')).toBeTruthy()
  expect(screen.getByText('1–6 of 10')).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Tasks, page 3'))
  expect(screen.getByText('13–13 of 13')).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Previous page of Tasks'))
  expect(screen.getByText('7–12 of 13')).toBeTruthy()
})
it('hides navigation for an empty or single page', () => {
  const { rerender } = render(<List length={6} />)
  expect(screen.queryByRole('navigation')).toBeNull()
  rerender(<List length={0} />)
  expect(screen.queryByRole('navigation')).toBeNull()
})
