import type { Place } from './landmarks'

type Location = Place['path'] | 'meditate'
export type Sound = Location | 'step' | 'pet' | 'water' | 'reward' | 'level' | 'wilt' | 'home' | 'write'

// Keep all island audio on one bus, separate from task alarms and the focus timer.
export function islandSound(enabled: boolean) {
  let audio: ReturnType<typeof createSoundscape> | undefined
  let place: Location | undefined
  let unlocked = false
  let paused = false
  const controller = new AbortController()
  const { signal } = controller
  function sync() {
    if (!paused && enabled && unlocked && !document.hidden && document.hasFocus()) {
      audio ??= createSoundscape()
      audio.visit(place)
      void audio.ctx.resume()
    } else if (audio) void audio.ctx.suspend()
  }
  function unlock() {
    unlocked = true
    sync()
  }
  window.addEventListener('pointerdown', unlock, { once: true, signal })
  window.addEventListener('keydown', unlock, { once: true, signal })
  window.addEventListener('focus', sync, { signal })
  window.addEventListener('blur', () => void audio?.ctx.suspend(), { signal })
  document.addEventListener('visibilitychange', sync, { signal })
  function play(sound: Sound) {
    if (!paused && enabled && !document.hidden && document.hasFocus()) audio?.play(sound)
  }
  return {
    play,
    visit(path?: Location) {
      if (place === path) return
      place = path
      audio?.visit(path)
      play(place ?? 'home')
    },
    pause(value: boolean) {
      paused = value
      sync()
    },
    enable(value: boolean) {
      enabled = value
      if (!value) {
        // Discard any scheduled notes so unmuting never replays an old reward.
        audio?.dispose()
        audio = undefined
      } else {
        unlock()
        play('home')
      }
    },
    dispose() {
      controller.abort()
      audio?.dispose()
    },
  }
}

function createSoundscape() {
  const ctx = new AudioContext()
  const output = ctx.createGain()
  output.gain.value = 0.42
  output.connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  function breeze(frequency: number, volume: number, drift: number) {
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = 0.84
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = drift
    depth.gain.value = frequency * 0.32
    lfo.connect(depth).connect(filter.frequency)
    lfo.start()
    const gain = ctx.createGain()
    gain.gain.value = 0
    gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.6)
    source.connect(filter).connect(gain).connect(output)
    source.start()
    return gain.gain
  }
  breeze(230, 0.19, 0.074)
  const brook = breeze(1150, 0.052, 0.137)
  function note(hz: number, duration: number, volume: number, delay = 0, end = hz) {
    const tone = ctx.createOscillator(),
      gain = ctx.createGain()
    const start = ctx.currentTime + delay
    tone.frequency.setValueAtTime(hz, start)
    tone.frequency.exponentialRampToValueAtTime(end, start + duration * 0.52)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(volume, start + 0.009)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    tone.connect(gain).connect(output)
    tone.start(start)
    tone.stop(start + duration)
  }
  function rustle(frequency: number, length: number, volume: number) {
    const source = ctx.createBufferSource()
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = frequency
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + length)
    source.connect(filter).connect(gain).connect(output)
    source.start(ctx.currentTime, Math.random() * 3, length)
  }
  function bell(hz: number, delay = 0, duration = 1.25) {
    note(hz, duration, 0.118, delay)
    note(hz * 2.01, duration * 0.48, 0.04, delay)
    note(hz * 3.98, duration * 0.26, 0.013, delay)
  }
  function bird() {
    note(1350, 0.18, 0.028, 0, 2200)
    note(1780, 0.26, 0.024, 0.19, 1300)
  }
  function play(sound: Sound) {
    switch (sound) {
      case 'step':
        rustle(720, 0.16, 0.11)
        return note(106 + Math.random() * 26, 0.093, 0.061, 0, 58)
      case 'pet':
        note(540, 0.15, 0.087, 0, 870)
        return note(670, 0.19, 0.06, 0.11, 1120)
      case 'water':
        note(380, 0.2, 0.067, 0, 870)
        return note(670, 0.19, 0.046, 0.1, 1320)
      case 'meditate':
        return bell(440, 0, 3.2)
      case 'write':
        rustle(3900, 0.43, 0.12)
        return note(740, 0.18, 0.03)
      case '/dashboard':
        note(190, 0.15, 0.14)
        return note(222, 0.19, 0.135, 0.14)
      case '/inbox':
        bell(988, 0, 0.52)
        return bell(740, 0.13, 0.65)
      case '/habits':
        rustle(3100, 0.85, 0.04)
        return bird()
      case '/calendar':
        bell(392)
        return bell(294, 0.35, 1.8)
      case '/focus':
        rustle(2100, 0.63, 0.19)
        return note(180, 0.24, 0.09, 0, 68)
      case '/stoic':
        bell(220, 0, 3.4)
        return bell(330, 0.06, 2.8)
      case '/today':
        note(330, 0.17, 0.138)
        return note(495, 0.18, 0.133, 0.083)
      case 'wilt':
        rustle(970, 0.54, 0.13)
        return note(350, 0.45, 0.068, 0, 196)
      case 'home':
        bell(660, 0, 0.6)
        return bell(494, 0.11, 0.8)
      case 'reward':
      case 'level':
        return (sound === 'level' ? [392, 494, 587, 784, 988, 1175] : [659, 988, 1319]).forEach((hz, i) =>
          bell(hz, i * 0.093, 0.75),
        )
    }
  }
  let place: Location | undefined
  const timer = window.setInterval(() => {
    if (ctx.state !== 'running') return
    if (place === '/focus' && Math.random() < 0.38)
      rustle(1200 + Math.random() * 2400, 0.035 + Math.random() * 0.09, 0.09)
    if (place === '/habits' && Math.random() < 0.036) bird()
  }, 520)
  return {
    ctx,
    play,
    visit(path?: Location) {
      place = path
      brook.setTargetAtTime(
        path === '/habits' ? 0.085 : path === '/focus' ? 0.018 : 0.052,
        ctx.currentTime,
        0.4,
      )
    },
    dispose() {
      clearInterval(timer)
      void ctx.close()
    },
  }
}
