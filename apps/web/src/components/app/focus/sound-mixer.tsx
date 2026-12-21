import { useValue } from '@legendapp/state/react'
import {
  AudioLines,
  CloudRain,
  Headphones,
  Music2,
  Radio,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react'
import { hasSound, sounds, useMixer } from '@todo/backend/focus-sounds'
import { mixer } from './sound-player'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const icons = {
  rain: CloudRain,
  river: Waves,
  forest: Trees,
  brown: AudioLines,
  pink: Wind,
  white: Radio,
  music: Music2,
}

export function SoundMixer() {
  const mix = useValue(mixer.mix$)
  const enabled = !mix.silent && hasSound(mix)
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant={enabled ? 'secondary' : 'ghost'}
          size="sm"
          aria-label="Focus sounds"
          title="Focus sounds"
        >
          <Headphones className={enabled ? 'text-primary' : undefined} />
          <span className="hidden sm:inline">Sounds</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <Controls />
      </DialogContent>
    </Dialog>
  )
}

function Controls() {
  const { levels, silent, selected, toggleSilence, toggle, setLevel } =
    useMixer(mixer)
  return (
    <>
      <DialogHeader>
        <DialogTitle>Focus sounds</DialogTitle>
        <DialogDescription>
          Mix sounds here to preview them. Your mix plays during focus blocks on
          this device.
        </DialogDescription>
      </DialogHeader>
      <div className="divide-y divide-hairline">
        {sounds.map(({ id, label }) => {
          const Icon = icons[id]
          const level = levels[id] ?? 0
          return (
            <div key={id} className="flex items-center gap-3 py-2.5">
              <Button
                variant={level ? 'secondary' : 'outline'}
                size="icon-lg"
                aria-label={label}
                aria-pressed={level > 0}
                onClick={() => toggle(id)}
                className={cn(level && 'text-primary')}
              >
                <Icon />
              </Button>
              <label className="min-w-0 flex-1 text-sm font-medium">
                <span className="flex justify-between gap-2">
                  {label}
                  <span
                    aria-hidden
                    className="tabular-nums text-muted-foreground"
                  >
                    {level}%
                  </span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={level}
                  aria-label={`${label} volume`}
                  aria-valuetext={`${level}%`}
                  onChange={(event) => setLevel(id, event.target.valueAsNumber)}
                  className="block h-6 w-full cursor-pointer accent-primary"
                />
              </label>
            </div>
          )
        })}
      </div>
      <Button variant="outline" disabled={!selected} onClick={toggleSilence}>
        {silent ? <Volume2 /> : <VolumeX />}
        {silent && selected ? 'Restore mix' : 'Silence'}
      </Button>
    </>
  )
}
