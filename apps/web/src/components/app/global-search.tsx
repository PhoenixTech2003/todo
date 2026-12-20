import { useState } from 'react'
import { useLocation, useNavigate, useParams } from '@tanstack/react-router'
import { formatForDisplay, useHotkey } from '@tanstack/react-hotkeys'
import { addDays, format } from 'date-fns'
import { Circle, CircleCheck, Layers, Leaf, List, Search } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLocalQuery, useNow } from '@/state/hooks'
import { groups } from '@/components/app/dashboard/app-sidebar'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'

type Hit = {
  id: string
  title: string
  hint?: string
  icon: LucideIcon
  open: () => void
  /** Where a task stands: done, overdue, due today or due later. */
  when?: { label: string; tone: keyof typeof TONES }
}

const TONES = {
  done: 'bg-muted text-muted-foreground',
  overdue: 'bg-destructive/15 text-destructive',
  today: 'bg-primary/15 text-primary',
  future: 'bg-accent text-accent-foreground',
}

const LIMIT = 6

/** One search for the whole app: the page you are on first, then the rest. */
export function GlobalSearch() {
  const [open, setOpen] = useState(false)
  useHotkey('Mod+K', () => setOpen((o) => !o))
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className="flex h-9 w-full max-w-sm items-center gap-2 rounded-lg border border-hairline bg-background px-3 text-sm text-muted-foreground transition-colors hover:bg-muted"
      >
        <Search className="size-4 shrink-0" />
        <span className="hidden flex-1 text-left sm:block">Search…</span>
        <kbd className="hidden font-mono text-[11px] sm:block">
          {formatForDisplay('Mod+K')}
        </kbd>
      </button>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Search"
        shouldFilter={false}
        description="Search this page and everything else"
      >
        {open && <Results close={() => setOpen(false)} />}
      </CommandDialog>
    </>
  )
}

function Results({ close }: { close: () => void }) {
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const path = useLocation({ select: (l) => l.pathname })
  const { workspaceId, listId } = useParams({ strict: false })
  const now = useNow()
  const today = format(now, 'yyyy-MM-dd')
  const tomorrow = format(addDays(now, 1), 'yyyy-MM-dd')
  const whenOf = (t: (typeof todos)[number]): Hit['when'] =>
    t.status === 'completed'
      ? { label: 'Done', tone: 'done' }
      : t.status === 'overdue'
        ? { label: 'Overdue', tone: 'overdue' }
        : t.dueDate === today
          ? { label: 'Today', tone: 'today' }
          : t.dueDate && t.dueDate > today
            ? {
                label:
                  t.dueDate === tomorrow
                    ? 'Tomorrow'
                    : format(new Date(t.dueDate + 'T12:00'), 'EEE d MMM'),
                tone: 'future',
              }
            : undefined

  const todos = useLocalQuery('GetAllTodos', {})
  const workspaces = useLocalQuery('getUserWorkspaces', {})
  const lists = useLocalQuery('GetUserListsForMove', {})
  const habits = useLocalQuery('getHabitsWithStatus', { today })

  const go = (fn: () => unknown) => () => {
    close()
    void fn()
  }
  const todoHits: Array<Hit & { listId: string | null; due?: string }> =
    oncePerSeries(todos)
      // Open tasks first; finished ones only fill in after them.
      .sort(
        (a, b) =>
          Number(a.status === 'completed') - Number(b.status === 'completed'),
      )
      .map((t) => ({
        id: t._id,
        title: t.title,
        hint: [t.location.workspaceTitle, t.location.listTitle ?? 'Inbox']
          .filter(Boolean)
          .join(' · '),
        icon: t.status === 'completed' ? CircleCheck : Circle,
        when: whenOf(t),
        listId: t.listId ?? null,
        due: t.status === 'overdue' ? today : (t.dueDate ?? undefined),
        open: go(() =>
          navigate({ to: '/todos/$todoId', params: { todoId: t._id } }),
        ),
      }))
  const listHits: Array<Hit & { workspaceId?: string }> = lists.map((l) => ({
    id: l._id,
    title: l.title,
    hint: l.workspaceTitle,
    icon: List,
    workspaceId: l.workspaceId,
    open: go(() =>
      navigate({
        to: '/dashboard/workspace/$workspaceId/lists/$listId/todos',
        params: { workspaceId: l.workspaceId, listId: l._id },
      }),
    ),
  }))
  const workspaceHits: Array<Hit> = workspaces.map((w) => ({
    id: w._id,
    title: w.title,
    hint: 'Workspace',
    icon: Layers,
    open: go(() =>
      navigate({
        to: '/dashboard/workspace/$workspaceId/lists',
        params: { workspaceId: w._id },
      }),
    ),
  }))
  const habitHits: Array<Hit> = habits.map((h) => ({
    id: h._id,
    title: h.title,
    hint: 'Habit',
    icon: Leaf,
    open: go(() =>
      navigate({ to: '/habits/$habitId', params: { habitId: h._id } }),
    ),
  }))
  const pageHits: Array<Hit> = groups.flat().map((p) => ({
    id: p.url,
    title: p.title,
    hint: 'Page',
    icon: p.icon,
    open: go(() => navigate({ to: p.url })),
  }))

  // What the current page shows, so its results come first.
  const here: Array<Hit> = listId
    ? todoHits.filter((t) => t.listId === listId)
    : workspaceId
      ? listHits.filter((l) => l.workspaceId === workspaceId)
      : path.startsWith('/today')
        ? todoHits.filter((t) => t.due === today)
        : path.startsWith('/inbox')
          ? todoHits.filter((t) => !t.listId)
          : path.startsWith('/dashboard')
            ? workspaceHits
            : path.startsWith('/habits')
              ? habitHits
              : []

  const q = query.trim().toLocaleLowerCase()
  const hit = (h: Hit) => !q || h.title.toLocaleLowerCase().includes(q)
  const hereIds = new Set(here.map((h) => h.id))
  const local = here.filter(hit).slice(0, q ? 20 : LIMIT)
  const everywhere = q
    ? [
        ...pageHits,
        ...workspaceHits,
        ...listHits,
        ...habitHits,
        ...todoHits,
      ].filter((h) => !hereIds.has(h.id) && hit(h))
    : pageHits

  return (
    <>
      <CommandInput
        placeholder="Search tasks, lists, workspaces, habits…"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        {local.length > 0 && (
          <CommandGroup heading="On this page">
            {local.map((h) => (
              <Row key={h.id} hit={h} />
            ))}
          </CommandGroup>
        )}
        {everywhere.length > 0 && (
          <CommandGroup heading={q ? 'Everywhere' : 'Go to'}>
            {everywhere.slice(0, 30).map((h) => (
              <Row key={h.id} hit={h} />
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </>
  )
}

/**
 * A recurring task once: its next open occurrence, or the latest one when
 * every occurrence is done.
 */
function oncePerSeries<
  T extends {
    _id: string
    seriesId?: string
    recurrence?: unknown
    status: string
    dueDate?: string
  },
>(todos: Array<T>) {
  const picked = new Map<string, T>()
  const rank = (t: T) =>
    [t.status !== 'completed' ? 0 : 1, t.dueDate ?? ''] as const
  for (const t of todos) {
    const key = t.seriesId ?? (t.recurrence ? t._id : undefined)
    if (!key) continue
    const best = picked.get(key)
    if (!best) {
      picked.set(key, t)
      continue
    }
    const [open, due] = rank(t)
    const [bestOpen, bestDue] = rank(best)
    if (
      open < bestOpen ||
      (open === bestOpen && (open ? due > bestDue : due < bestDue))
    )
      picked.set(key, t)
  }
  return todos.filter((t) => {
    const key = t.seriesId ?? (t.recurrence ? t._id : undefined)
    return !key || picked.get(key) === t
  })
}

function Row({
  hit: { id, title, hint, icon: Icon, open, when },
}: {
  hit: Hit
}) {
  const done = when?.tone === 'done'
  return (
    <CommandItem value={id} onSelect={open}>
      <Icon className="text-muted-foreground" />
      <span
        className={
          'min-w-0 flex-1 truncate' +
          (done ? ' text-muted-foreground line-through' : '')
        }
      >
        {title}
      </span>
      {hint && (
        <span className="max-w-[40%] shrink truncate text-xs text-muted-foreground">
          {hint}
        </span>
      )}
      {when && (
        <span
          className={
            'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ' +
            TONES[when.tone]
          }
        >
          {when.label}
        </span>
      )}
    </CommandItem>
  )
}
