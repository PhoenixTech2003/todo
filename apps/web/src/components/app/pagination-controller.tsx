import { ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react'
import type { PageControls } from '@todo/backend/paging'
import './pagination.css'

export function PaginationController({
  page,
  label,
}: {
  page: PageControls
  label: string
}) {
  const { current, pages, total, start, end, go } = page
  if (pages < 2) return null
  const first = Math.max(1, Math.min(current - 2, pages - 4))
  function change(next: number, node: HTMLElement) {
    go(next)
    const region = node.closest('nav')?.parentElement
    const pane = region?.closest('[data-scroll-restoration-id]')
    if (
      region &&
      pane &&
      region.getBoundingClientRect().top < pane.getBoundingClientRect().top
    )
      region.scrollIntoView({ block: 'start' })
  }
  return (
    <nav className="pager" aria-label={label + ' pages'}>
      <div>
        <span aria-live="polite">
          {start + 1}–{end} of {total}
        </span>
        <button
          type="button"
          aria-label={'Previous page of ' + label}
          disabled={current === 1}
          onClick={(e) => change(current - 1, e.currentTarget)}
        >
          <ChevronLeft size={17} />
        </button>
        <div className="page-numbers">
          {Array.from({ length: Math.min(5, pages) }, (_, i) => first + i).map(
            (n) => (
              <button
                key={n}
                type="button"
                aria-label={label + ', page ' + n}
                aria-current={n === current ? 'page' : undefined}
                onClick={(e) => change(n, e.currentTarget)}
              >
                {n}
              </button>
            ),
          )}
        </div>
        <label className={pages > 5 ? '' : 'short-set'}>
          {current} / {pages}
          <ChevronsUpDown size={14} />
          <select
            aria-label={'Jump to page of ' + label}
            value={current}
            onChange={(e) => change(Number(e.target.value), e.currentTarget)}
          >
            {Array.from({ length: pages }, (_, i) => (
              <option value={i + 1} key={i}>
                Page {i + 1}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          aria-label={'Next page of ' + label}
          disabled={current === pages}
          onClick={(e) => change(current + 1, e.currentTarget)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </nav>
  )
}
