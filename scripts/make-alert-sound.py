#!/usr/bin/env python3
"""Writes the notification chime: three overlapping bronze bell tones.

Run from the repo root. The same file plays on mobile, web and desktop. Mobile
bundles it into the APK, so a new chime reaches the phone with a new build,
not an OTA.
"""
import array
import math
import wave

RATE = 44100


def note(freq, length, gain):
    """A soft mallet, a long bell tone and a shimmer that fades first."""
    partials = [(1, 1, 3.1), (2.01, 0.26, 5.1), (2.71, 0.08, 8), (3.98, 0.11, 12)]
    out = []
    for i in range(int(RATE * length)):
        t = i / RATE
        attack = min(1.0, t / 0.004)
        sample = sum(
            amp * math.exp(-decay * t) * math.sin(2 * math.pi * freq * mult * t)
            for mult, amp, decay in partials
        )
        out.append(gain * attack * sample)
    return out


def mix(track, sound, at):
    start = int(RATE * at)
    for i, sample in enumerate(sound):
        track[start + i] += sample


track = [0.0] * int(RATE * 2.15)
# Echo the island's reward bells, with a longer final note for reminders.
mix(track, note(523.25, 1.95, 0.7), 0.0)   # C5
mix(track, note(659.25, 1.85, 0.57), 0.18) # E5
mix(track, note(987.77, 1.72, 0.64), 0.43) # B5
mix(track, note(493.88, 1.72, 0.26), 0.43) # B4

fade = int(RATE * 0.05)
for i in range(fade):
    track[-1 - i] *= i / fade
peak = max(abs(s) for s in track)
pcm = array.array("h", (int(s / peak * 0.85 * 32767) for s in track))

for path in ("apps/mobile/assets/sounds/todo_alert.wav", "apps/web/public/sounds/alert.wav"):
    with wave.open(path, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(pcm.tobytes())
