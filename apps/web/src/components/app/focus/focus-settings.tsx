import { useEffect, useState } from 'react'
import { useMutation } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { LIMITS, firstHoursPomos } from '@todo/backend/convex/pomodoro/timer'
import { toast } from 'sonner'
import type { PomodoroSettings } from '@todo/backend/convex/pomodoro/timer'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { playChime } from '@/lib/chime'

const NUMBERS: Array<{ key: keyof typeof LIMITS; label: string; unit: string }> = [
  { key: 'focusMinutes', label: 'Focus', unit: 'min' },
  { key: 'shortBreakMinutes', label: 'Short break', unit: 'min' },
  { key: 'longBreakMinutes', label: 'Long break', unit: 'min' },
  { key: 'longBreakEvery', label: 'Long break every', unit: 'pomos' },
]

const SWITCHES = [
  { key: 'autoStartBreaks', label: 'Start breaks by themselves' },
  { key: 'autoStartFocus', label: 'Start focus after a break by itself' },
  { key: 'sound', label: 'Chime for alerts on web and desktop' },
] as const

export function FocusSettings({
  open,
  onOpenChange,
  settings,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: PomodoroSettings
}) {
  const save = useMutation(api.pomodoro.mutations.updateSettings)
  const [draft, setDraft] = useState(settings)
  useEffect(() => {
    if (open) setDraft(settings)
  }, [open, settings])
  const valid = NUMBERS.every(({ key }) => {
    const { min, max } = LIMITS[key]
    return Number.isInteger(draft[key]) && draft[key] >= min && draft[key] <= max
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pomodoro settings</DialogTitle>
          <DialogDescription>
            These follow you to every device. A phase under way keeps its
            length.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4">
          {NUMBERS.map(({ key, label, unit }) => (
            <div key={key} className="flex flex-col gap-1.5">
              <Label htmlFor={key}>
                {label} <span className="text-muted-foreground">({unit})</span>
              </Label>
              <Input
                id={key}
                type="number"
                min={LIMITS[key].min}
                max={LIMITS[key].max}
                value={Number.isNaN(draft[key]) ? '' : draft[key]}
                onChange={(event) =>
                  setDraft({ ...draft, [key]: event.target.valueAsNumber })
                }
              />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3">
          {SWITCHES.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-4">
              <Label htmlFor={key}>{label}</Label>
              <Switch
                id={key}
                checked={draft[key]}
                onCheckedChange={(checked) =>
                  setDraft({ ...draft, [key]: checked })
                }
              />
            </div>
          ))}
        </div>
        {valid && (
          <p className="rounded-lg bg-surface-sunken px-3 py-2 text-sm text-muted-foreground">
            Your first 3 hours come to{' '}
            <span className="font-semibold text-foreground">
              {firstHoursPomos(draft)} pomodoros
            </span>
            , breaks included.
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" onClick={playChime}>
            Play the chime
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              save(draft)
                .then(() => onOpenChange(false))
                .catch(() => toast.error('Could not save your settings'))
            }}
          >
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
