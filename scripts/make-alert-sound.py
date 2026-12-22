#!/usr/bin/env python3
"""Generate Bloom for web, desktop and mobile. Run from the repo root."""
import array
import random
import wave
from math import cos, exp, pi, sin, sqrt, tau

RATE = 44100
track = [0.0] * round(RATE * 0.86)


def fade(t, duration):
    return 0.5 - 0.5 * cos(pi * min(t / duration, 1))


def note(at, freq, gain, rise, partials, bend=0, settle=0.018):
    """Ease into pitch. Each partial has its own frequency ratio, gain and decay."""
    start = round(at * RATE)
    for i in range(start, len(track)):
        t = (i - start) / RATE
        phase = tau * freq * (t + bend * settle * (1 - exp(-t / settle)))
        track[i] += gain * fade(t, rise) * sum(
            amp * exp(-t / decay) * sin(phase * ratio)
            for ratio, amp, decay in partials
        )


def breath():
    """Add a faint puff of filtered noise as the chord opens."""
    rng = random.Random(73)
    start = round(0.012 * RATE)
    noise = [rng.gauss(0, 1) for _ in range(len(track) - start)]
    # Two band-pass filters, each with a center frequency, Q and gain.
    for freq, q, gain in [(580, 1.3, 0.6), (1220, 1.5, 0.3)]:
        w = tau * freq / RATE
        alpha = sin(w) / (2 * q)
        b = alpha / (1 + alpha)
        c = 2 * cos(w) / (1 + alpha)
        d = (1 - alpha) / (1 + alpha)
        prev = older = 0.0
        for i, x in enumerate(noise):
            t = i / RATE
            y = b * (x - (noise[i - 2] if i >= 2 else 0)) + c * prev - d * older
            older, prev = prev, y
            track[start + i] += y / sqrt(b) * 0.029 * gain * fade(t, 0.047) * exp(-t / 0.074)


def reflections():
    direct = track.copy()
    rng = random.Random(31)
    for i in range(54):
        lag = 0.009 + 0.0019 * i + rng.random() * 0.002
        delay = round(RATE * lag)
        gain = 0.069 * rng.uniform(-1, 1) * exp(-lag / 0.044)
        for j in range(delay, len(track)):
            track[j] += gain * direct[j - delay]


# D4, A4 and E5 swell together.
note(0.002, 293.665, 1, 0.045,
     [(1, 1, 0.136), (2, 0.21, 0.102), (3.003, 0.094, 0.086)], -0.014, 0.035)
note(0.038, 440, 0.81, 0.059,
     [(1, 1, 0.126), (0.995, 0.36, 0.112), (2.002, 0.119, 0.072)], -0.008, 0.043)
note(0.091, 659.255, 0.32, 0.078, [(1, 1, 0.113)])
breath()
reflections()

for i in range(round(0.060 * RATE)):
    track[-1 - i] *= fade(i / RATE, 0.060)
level = 0.245 / max(map(abs, track))
pcm = array.array("h", (round(s * level * 32767) for s in track))

for path in ("apps/mobile/assets/sounds/todo_alert.wav", "apps/web/public/sounds/bloom.wav"):
    with wave.open(path, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(pcm.tobytes())
