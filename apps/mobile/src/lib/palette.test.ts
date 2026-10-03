/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { palette } from './palette'

function luminance(hex: string) {
  const rgb = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722
}
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

describe.each(['light', 'dark'] as const)('%s palette', (mode) => {
  const theme = palette[mode]
  it('keeps small text readable across page, card, and task surfaces', () => {
    for (const surface of [
      theme.background,
      theme.card,
      theme.taskBackground,
    ]) {
      expect(contrast(theme.foreground, surface)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(theme.mutedForeground, surface)).toBeGreaterThanOrEqual(
        4.5,
      )
    }
  })
  it('keeps action labels and colored checkbox marks readable', () => {
    expect(
      contrast(theme.primaryForeground, theme.primary),
    ).toBeGreaterThanOrEqual(4.5)
    expect(
      contrast(theme.destructiveForeground, theme.destructive),
    ).toBeGreaterThanOrEqual(4.5)
    for (const fill of [
      theme.destructive,
      theme.medium,
      theme.low,
      ...Object.values(theme.categories),
    ]) {
      expect(
        contrast(theme.checkboxForeground, fill),
        fill,
      ).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('keeps native and CSS theme tokens in sync', () => {
    const css = readFileSync(new URL('../global.css', import.meta.url), 'utf8')
    const block =
      mode === 'light' ? css.split('@media')[0] : css.split('@media')[1]
    for (const [key, value] of Object.entries(theme)) {
      if (typeof value !== 'string') continue
      const token = key.replace(
        /[A-Z]/g,
        (letter) => `-${letter.toLowerCase()}`,
      )
      expect(block).toContain(`--color-${token}: ${value.toLowerCase()};`)
    }
  })
})
