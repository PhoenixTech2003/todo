#!/usr/bin/env python3
"""Writes the notification chime: two soft marimba-like notes, a rising fourth.

Run from the repo root. The same file plays on mobile, web and desktop. Mobile
bundles it into the APK, so a new chime reaches the phone with a new build,
not an OTA.
"""
import array
import math
import wave

RATE = 44100


def note(freq, length, gain):
    """A struck bar: a fundamental, its woody overtones and a soft attack."""
    partials = [(1, 1.0, 3.2), (2, 0.28, 6.0), (3.93, 0.16, 11.0), (9.2, 0.04, 26.0)]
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


track = [0.0] * int(RATE * 1.5)
mix(track, note(659.25, 1.1, 0.8), 0.0)  # E5
mix(track, note(880.0, 1.3, 1.0), 0.17)  # A5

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
