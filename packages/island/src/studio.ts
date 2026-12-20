import * as T from 'three'
import { Model, glow, randomSequence } from './forms'

// An open cutaway of the cabin. The stool and the book line up with the
// seated player's paws and pen in local coordinates.
export function studio(halo: T.Texture) {
  const room = new T.Group()
  const m = new Model(),
    bright = new Model()
  const oak = '#ab5c39',
    trim = '#57283a',
    brass = '#edac4e',
    page = '#ffe8b4'
  const random = randomSequence(824)
  for (let i = 0; i < 14; i++) {
    m.box([0, -0.12, i * 0.3 - 1.94], [5.42, 0.23, 0.293], i % 2 ? '#b66a48' : '#c77a4b')
  }
  m.box([0, -0.24, 0], [5.54, 0.19, 4.34], trim)
  for (let j = 0; j < 12; j++) {
    const y = 0.126 + j * 0.249
    m.box([0, y, -2], [5.4, 0.244, 0.18], j % 2 ? '#ac5a3b' : '#9d5036')
    m.box([-2.61, y, 0], [0.18, 0.244, 4.05], j % 2 ? '#9d5036' : '#924632')
  }
  for (const x of [-2.56, 2.56]) m.box([x, 1.5, -1.91], [0.26, 3.12, 0.26], trim)
  m.box([-2.57, 1.5, 2], [0.27, 3.12, 0.26], trim)
  m.box([0, 3, -2], [5.55, 0.19, 0.31], trim)
  m.box([-2.61, 3, 0], [0.31, 0.19, 4.14], trim)
  // Bookshelves, gilt spines, window and draped curtains.
  const colors = ['#295c75', '#a92b3a', '#4e8682', '#d58a31', '#663961', '#37816b']
  for (const x of [-2.29, -0.48]) m.box([x, 1.29, -1.63], [0.131, 2.57, 0.5], trim)
  for (let y = 0; y < 5; y++) {
    m.box([-1.39, 0.1 + y * 0.61, -1.63], [2, 0.106, 0.57], trim)
    m.box([-1.39, 0.12 + y * 0.61, -1.331], [2, 0.049, 0.035], brass)
    if (y === 4) break
    for (let i = 0; i < 10; i++) {
      const x = -2.135 + i * 0.165,
        h = 0.3 + 0.2 * random(),
        base = 0.16 + y * 0.61
      m.box([x, base + h / 2, -1.62], [0.154, h, 0.39], colors[Math.floor(random() * 6)])
      for (const d of [0.07, h - 0.073]) m.box([x, base + d, -1.416], [0.123, 0.023, 0.02], brass)
    }
  }
  const pane = new Model()
  pane.box([1.12, 1.71, -1.886], [2.15, 1.74, 0.05], '#fff5da')
  const windowpane = pane.mesh(true)
  room.add(windowpane)
  for (const x of [0.05, 1.12, 2.19]) m.box([x, 1.71, -1.8], [0.098, 1.88, 0.16], trim)
  for (const y of [0.84, 1.71, 2.58]) m.box([1.12, y, -1.79], [2.3, 0.095, 0.16], trim)
  m.box([1.12, 0.78, -1.7], [2.63, 0.12, 0.55], oak)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++)
      m.box(
        [1.12 + side * (0.79 + i * 0.127), 1.74, -1.65],
        [0.16, 1.88, 0.14],
        i % 2 ? '#287d81' : '#245c70',
        [0, 0, side * 0.103],
      )
    m.box([1.12 + side * 0.97, 1.38, -1.55], [0.44, 0.088, 0.13], brass)
  }
  m.box([0, 0.015, 0.3], [3.99, 0.022, 2.72], '#263e56')
  m.box([0, 0.033, 0.3], [3.84, 0.018, 2.6], '#edb14e')
  m.box([0, 0.049, 0.3], [3.75, 0.015, 2.51], '#217679')
  for (const side of [-1, 1])
    for (let i = -5; i <= 5; i++)
      m.box([i * 0.32, 0.062, 0.3 + side * 1.06], [0.129, 0.016, 0.129], page, [0, 0.785, 0])
  m.pole([0, 0.25, -0.32], 0.165, 0.43, trim)
  m.pole([0, 0.42, -0.32], 0.5, 0.12, oak)
  m.pole([0, 0.495, -0.32], 0.43, 0.08, '#b33042')
  for (const x of [-1.31, 1.31])
    for (const z of [0.256, 0.96]) {
      m.box([x, 0.4, z], [0.158, 0.72, 0.16], trim)
      m.box([x, 0.16, z], [0.167, 0.096, 0.17], brass)
    }
  m.box([0, 0.725, 0.61], [3.13, 0.199, 1.14], trim)
  m.box([0, 0.834, 0.61], [3.23, 0.072, 1.22], oak)
  m.box([0, 0.887, 0.55], [1.33, 0.028, 0.715], '#5b3442')
  for (const side of [-1, 1]) {
    m.box([side * 0.296, 0.919, 0.55], [0.58, 0.05, 0.66], page, [0, 0, side * 0.039])
    for (let j = 0; j < (side === 1 ? 2 : 6); j++)
      m.box([side * 0.296, 0.955, 0.34 + j * 0.082], [0.4 - 0.12 * random(), 0.006, 0.017], '#956343')
  }
  const ink = new Model()
  for (let i = 0; i < 4; i++)
    ink.box([0.296, 0.958, 0.503 + i * 0.082], [0.395 - 0.08 * random(), 0.006, 0.02], trim)
  const writing = ink.mesh()
  room.add(writing)
  m.pole([0.82, 0.973, 0.5], 0.123, 0.197, '#282144')
  m.pole([0.82, 1.094, 0.5], 0.081, 0.06, brass)
  for (let i = 0; i < 3; i++) {
    m.box([-1.06, 0.957 + i * 0.138, 0.61], [0.58, 0.132, 0.48], colors[i], [0, i * 0.12, 0])
    m.box([-1.06, 0.957 + i * 0.138, 0.61], [0.545, 0.083, 0.497], page, [0, i * 0.12, 0])
  }
  m.pole([1.262, 0.92, 0.67], 0.199, 0.105, brass)
  m.pole([1.262, 1.185, 0.67], 0.083, 0.5, page)
  bright.gem([1.262, 1.531, 0.67], [0.067, 0.156, 0.067], '#fff496')
  glow(room, halo, [1.26, 1.55, 0.69], 1.69, '#ff9213', 0.94)
  const candle = new T.PointLight('#ff9429', 2.6, 3.5)
  candle.position.set(1.26, 1.53, 0.67)
  room.add(m.mesh(), bright.mesh(true), candle)
  return { room, windowpane, writing, candle }
}
