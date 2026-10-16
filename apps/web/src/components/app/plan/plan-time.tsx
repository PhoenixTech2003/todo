import { useMutation } from 'convex/react'
import { toast } from 'sonner'
import { api } from '@todo/backend/convex/_generated/api'
import { Input } from '@/components/ui/input'

/** When the evening draft arrives, in the user's own time zone. */
export function PlanTime({
  settings,
}: {
  settings: { time: string; timeZone: string } | null
}) {
  const save = useMutation(api.planner.mutations.saveSettings)
  return (
    <label className="flex flex-wrap items-center gap-2">
      Tomorrow’s draft arrives each evening at
      <Input
        type="time"
        // Keyed so a change from another device replaces what's shown.
        key={settings?.time}
        defaultValue={settings?.time ?? '20:00'}
        className="h-8 w-28 font-mono text-xs"
        onBlur={(event) => {
          const time = event.target.value
          if (!time || time === settings?.time) return
          void save({
            time,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          })
            .then(() => toast.success(`Drafts now arrive at ${time}`))
            .catch(() => toast.error('Choose a time like 20:00'))
        }}
      />
    </label>
  )
}
