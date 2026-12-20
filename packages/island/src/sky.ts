import { randomSequence } from './forms'

import type { IslandTime } from './time'

export const skies = {
  morning: ['#365898', '#80caf2', '#ffe4aa', '#ffbb86', '#90c5df', '#496bb2'],
  afternoon: ['#24558e', '#5bafdf', '#98e0f1', '#fff5ca', '#7cbfd9', '#537fba'],
  evening: ['#292052', '#864693', '#ed8189', '#ffc36e', '#ae617a', '#453369'],
  night: ['#0e1440', '#2b3176', '#6859ab', '#af79b6', '#544793', '#28245c'],
}

// Painted in screen space so stars stay distant as the island turns.
export function paintSky(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  { period, daylight }: IslandTime,
) {
  const rand = randomSequence(233)
  const ctx = canvas.getContext('2d')!
  const scale = Math.min(2, devicePixelRatio)
  canvas.width = width * scale
  canvas.height = height * scale
  ctx.scale(scale, scale)
  const gradient = ctx.createLinearGradient(0, 0, 0, height)
  for (const [i, color] of skies[period].entries()) {
    gradient.addColorStop(i / 5, color)
  }
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  function glow(x: number, y: number, r: number, color: string) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, r)
    light.addColorStop(0, color)
    light.addColorStop(1, color.slice(0, 7) + '00')
    ctx.fillStyle = light
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  glow(0.76 * width, 0.61 * height, height * 0.71, daylight ? '#fffad391' : '#ff996d99')
  glow(0, 0.56 * height, width * 0.5, daylight ? '#a0eeff73' : '#4e46c597')
  if (!daylight)
    for (let i = 0; i < (width * height) / 2100; i++) {
      const x = rand() * width,
        y = rand() * height * 0.69,
        r = rand() ** 5 * 1.24 + 0.38
      ctx.fillStyle = `rgba(255,245,233,${0.19 + rand() * 0.8})`
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 2 * Math.PI)
      ctx.fill()
      if (rand() < 0.075) {
        ctx.beginPath()
        ctx.moveTo(x, y - 6)
        ctx.quadraticCurveTo(x, y, x + 4, y)
        ctx.quadraticCurveTo(x, y, x, y + 6)
        ctx.quadraticCurveTo(x, y, x - 4, y)
        ctx.quadraticCurveTo(x, y, x, y - 6)
        ctx.fill()
        glow(x, y, 7, '#ffd6b645')
      }
    }
  const moonX = 0.897 * width,
    moonY = (period === 'evening' ? 0.36 : period === 'afternoon' ? 0.18 : 0.25) * height,
    radius = Math.min(width, height) * 0.047
  glow(moonX, moonY, radius * 4.4, '#ffbd8375')
  glow(moonX, moonY, radius * 1.8, '#ffda9873')
  ctx.fillStyle = '#fff3c5'
  ctx.beginPath()
  if (period !== 'night') ctx.arc(moonX, moonY, radius, 0, Math.PI * 2)
  else {
    ctx.arc(moonX, moonY, radius, 0.23, 4.03)
    ctx.bezierCurveTo(
      moonX - radius * 0.97,
      moonY - radius * 0.04,
      moonX + radius * 0.15,
      moonY + radius * 0.89,
      moonX + radius * 0.975,
      moonY + radius * 0.23,
    )
  }
  ctx.fill()

  // Successive banks of clouds with sunlit rims and cooler undersides.
  for (const [layer, top, bottom] of daylight
    ? ([
        [0.59, '#fff6de', '#93c8df'],
        [0.67, '#daefff', '#7ca4d4'],
        [0.76, '#a1c9e6', '#687cb6'],
        [0.86, '#7295c7', '#4a6196'],
        [1.01, '#515f98', '#262f60'],
      ] as const)
    : ([
        [0.59, '#ffbea2', '#bf7eb6'],
        [0.67, '#ef9eae', '#8f68b2'],
        [0.76, '#b580c5', '#65549e'],
        [0.86, '#8063b1', '#443e86'],
        [1.01, '#544899', '#28245c'],
      ] as const)) {
    const r = height * (0.059 + (layer - 0.59) * 0.17)
    const base = layer * height
    const fill = ctx.createLinearGradient(0, base - r * 1.55, 0, base + r * 0.82)
    fill.addColorStop(0, top)
    fill.addColorStop(1, bottom)
    ctx.fillStyle = fill
    ctx.beginPath()
    for (let x = -r; x < width + r; x += r * 0.36) {
      const y = base + Math.sin(x * 0.011 + layer * 29) * r * 0.4 + (rand() - 0.5) * r * 0.44
      const size = (0.45 + rand() * 0.83) * r
      ctx.moveTo(x + size * 1.47, y)
      ctx.ellipse(x, y, size * 1.47, size, 0, 0, Math.PI * 2)
      ctx.rect(x - size, y, size * 2, height)
    }
    ctx.fill()
  }

  for (const [u, v, size] of [
    [0.962, 0.445, 0.046],
    [0.252, 0.298, 0.042],
    [0.06, 0.72, 0.098],
    [0.868, 0.68, 0.032],
  ]) {
    ctx.save()
    ctx.translate(width * u, height * v)
    ctx.scale(height * size, height * size)
    ctx.globalAlpha = 0.69
    ctx.fillStyle = '#494182'
    ctx.beginPath()
    ctx.moveTo(-1, 0)
    for (const [x, y] of [
      [-0.86, 0.4],
      [-0.61, 0.48],
      [-0.48, 0.94],
      [-0.04, 1.19],
      [0.24, 0.7],
      [0.5, 0.6],
      [0.72, 0.28],
      [1, 0.06],
      [0.87, -0.08],
      [-0.83, -0.1],
    ])
      ctx.lineTo(x, y)
    ctx.fill()
    ctx.fillStyle = '#7664ab'
    ctx.beginPath()
    ctx.ellipse(0, -0.041, 1, 0.17, 0, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 7; i++) {
      const x = rand() * 1.49 - 0.745,
        h = rand() * 0.81 + 0.44
      ctx.fillStyle = i % 2 ? '#52488c' : '#3f397a'
      ctx.beginPath()
      for (let k = 0; k < 3; k++) {
        const r = h * (0.23 - k * 0.047),
          y = -0.04 - k * h * 0.24
        ctx.moveTo(x - r, y)
        ctx.lineTo(x, y - h * 0.55)
        ctx.lineTo(x + r, y)
      }
      ctx.fill()
    }
    ctx.restore()
  }
}
