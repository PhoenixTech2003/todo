import { useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { Pencil, Quote, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@todo/backend/convex/_generated/api'
import { useFocus } from './use-focus'
import type { Doc } from '@todo/backend/convex/_generated/dataModel'
import type { Priority } from '@/components/app/todos/entry-fields'
import { PRIORITY_SPINE, PriorityMargin } from '@/components/app/todos/entry-fields'
import { BackButton } from '@/components/app/back-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'

const fail = (error: Error) => toast.error(error.message)

/** The quotes a break shows, and whether breaks show them. */
export function QuotesPage() {
  const { settings } = useFocus()
  const quotes = useQuery(api.quotes.queries.list)
  const saveSettings = useMutation(api.pomodoro.mutations.updateSettings)
  const create = useMutation(api.quotes.mutations.create)
  const [editing, setEditing] = useState<string>()
  const on = settings?.quotes !== false
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-2 sm:p-6">
      <header className="flex items-center gap-3">
        <BackButton />
        <h2 className="text-sm font-semibold text-muted-foreground">
          Break quotes
        </h2>
      </header>

      {settings && (
        <section className="flex flex-col gap-3 rounded-xl border border-hairline bg-card px-4 py-3">
          {[
            {
              id: 'quotes',
              label: 'Show a quote on each break',
              checked: on,
              disabled: false,
              change: (show: boolean) => ({ ...settings, quotes: show }),
            },
            {
              id: 'favouriteQuotesOnly',
              label: 'Only favourites',
              checked: !!settings.favouriteQuotesOnly,
              disabled: !on,
              change: (favouriteQuotesOnly: boolean) => ({
                ...settings,
                favouriteQuotesOnly,
              }),
            },
          ].map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-4">
              <Label htmlFor={row.id} className={row.disabled ? 'opacity-50' : ''}>
                {row.label}
              </Label>
              <Switch
                id={row.id}
                checked={row.checked}
                disabled={row.disabled}
                onCheckedChange={(checked) =>
                  void saveSettings(row.change(checked)).catch(fail)
                }
              />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Each break picks one at random. Higher priority quotes come up more
            often.
          </p>
        </section>
      )}

      <QuoteForm
        submitLabel="Add quote"
        onSubmit={(fields) => create(fields).then(() => true)}
      />

      {quotes === undefined ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : quotes.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-hairline px-6 py-10 text-center">
          <Quote className="size-6 text-muted-foreground" />
          <p className="text-sm font-semibold">No quotes yet</p>
          <p className="text-sm text-muted-foreground">
            Add words you want to read while you rest.
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {quotes.map((quote) =>
            editing === quote._id ? (
              <li key={quote._id}>
                <QuoteEditor quote={quote} onDone={() => setEditing(undefined)} />
              </li>
            ) : (
              <QuoteRow
                key={quote._id}
                quote={quote}
                onEdit={() => setEditing(quote._id)}
              />
            ),
          )}
        </ul>
      )}
    </div>
  )
}

type Fields = { text: string; author: string; priority: Priority }

function QuoteForm({
  initial = { text: '', author: '', priority: 'none' },
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Fields
  submitLabel: string
  /** Resolves true when the form should clear. */
  onSubmit: (fields: Fields) => Promise<boolean>
  onCancel?: () => void
}) {
  const [fields, setFields] = useState(initial)
  const [saving, setSaving] = useState(false)
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-hairline bg-card px-4 py-3 shadow-elev-1"
      onSubmit={(event) => {
        event.preventDefault()
        if (!fields.text.trim()) return
        setSaving(true)
        onSubmit(fields)
          .then((clear) => clear && setFields(initial))
          .catch(fail)
          .finally(() => setSaving(false))
      }}
    >
      <Textarea
        aria-label="Quote"
        placeholder="A quote to read on your breaks…"
        value={fields.text}
        onChange={(event) => setFields({ ...fields, text: event.target.value })}
        className="min-h-20"
      />
      <Input
        aria-label="Author or source"
        placeholder="Author or source (optional)"
        value={fields.author}
        onChange={(event) =>
          setFields({ ...fields, author: event.target.value })
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PriorityMargin
          name={`priority-${submitLabel}`}
          value={fields.priority}
          onChange={(priority) => setFields({ ...fields, priority })}
        />
        <div className="flex gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={saving || !fields.text.trim()}>
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  )
}

function QuoteEditor({
  quote,
  onDone,
}: {
  quote: Doc<'quotes'>
  onDone: () => void
}) {
  const update = useMutation(api.quotes.mutations.update)
  return (
    <QuoteForm
      initial={{
        text: quote.text,
        author: quote.author ?? '',
        priority: quote.priority,
      }}
      submitLabel="Save"
      onCancel={onDone}
      onSubmit={(fields) =>
        update({ quoteId: quote._id, ...fields }).then(() => {
          onDone()
          return false
        })
      }
    />
  )
}

function QuoteRow({
  quote,
  onEdit,
}: {
  quote: Doc<'quotes'>
  onEdit: () => void
}) {
  const update = useMutation(api.quotes.mutations.update)
  const remove = useMutation(api.quotes.mutations.remove)
  const create = useMutation(api.quotes.mutations.create)
  const { text, author, priority, favourite } = quote
  const deleteQuote = () =>
    remove({ quoteId: quote._id })
      .then(() =>
        toast('Quote deleted', {
          action: {
            label: 'Undo',
            onClick: () =>
              void create({ text, author, priority, favourite }).catch(fail),
          },
        }),
      )
      .catch(fail)
  return (
    <li
      className="spine flex items-start gap-2 rounded-xl border border-hairline bg-card py-3 pr-2 pl-5"
      style={{ '--spine': PRIORITY_SPINE[priority] } as React.CSSProperties}
    >
      <figure className="min-w-0 flex-1">
        <blockquote className="text-sm leading-relaxed whitespace-pre-line">
          {text}
        </blockquote>
        {author && (
          <figcaption className="mt-1 text-xs text-muted-foreground">
            — {author}
          </figcaption>
        )}
      </figure>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={favourite ? 'Remove from favourites' : 'Add to favourites'}
        aria-pressed={favourite}
        title={favourite ? 'Favourite' : 'Make favourite'}
        onClick={() =>
          void update({ quoteId: quote._id, favourite: !favourite }).catch(fail)
        }
      >
        <Star
          className={`size-4 ${favourite ? 'fill-chart-4 text-chart-4' : ''}`}
        />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Edit quote"
        title="Edit"
        onClick={onEdit}
      >
        <Pencil className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Delete quote"
        title="Delete"
        onClick={() => void deleteQuote()}
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  )
}

/** The quote a break shows under the clock. */
export function BreakQuote({
  quote,
}: {
  quote: Pick<Doc<'quotes'>, 'text' | 'author'>
}) {
  return (
    <figure className="rounded-xl border border-hairline bg-card px-5 py-4 text-center shadow-elev-1">
      <blockquote className="text-base leading-relaxed text-balance whitespace-pre-line italic">
        “{quote.text}”
      </blockquote>
      {quote.author && (
        <figcaption className="mt-2 text-xs text-muted-foreground">
          — {quote.author}
        </figcaption>
      )}
    </figure>
  )
}
