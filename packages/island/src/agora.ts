import { Model } from './forms'

export const reflections = [
  'What can you influence today?',
  'Which worry can you set down?',
  'Where could you practise patience?',
  'What would a fair decision look like?',
  'Who deserves your full attention?',
]

export function agora() {
  const m = new Model(),
    stone = '#ffedcf',
    shade = '#bd9f94',
    blue = '#236183',
    gold = '#e6a549'
  // A stoa opening onto a circular court, with two tiers of stone seats.
  for (let i = 0; i < 3; i++)
    m.pole([0, -0.402 + i * 0.156, 0], 3.3 - i * 0.156, 0.164, i === 1 ? shade : stone)
  m.pole([0, 0, 0], 1.66, 0.021, blue)
  m.pole([0, 0.015, 0], 1.54, 0.018, gold)
  m.pole([0, 0.027, 0], 1.45, 0.013, '#f6cf97')
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    m.box([1.25 * Math.sin(a), 0.038, 1.25 * Math.cos(a)], [0.158, 0.022, 0.158], blue, [0, a + 0.785, 0])
    if (i % 2 === 0)
      m.box([0.61 * Math.sin(a), 0.043, 0.61 * Math.cos(a)], [0.099, 0.019, 0.67], gold, [0, a, 0])
  }
  for (const s of [-1, 1]) {
    for (let tier = 0; tier < 2; tier++)
      for (let i = 0; i < 5; i++) {
        const a = s * (0.75 + i * 0.32),
          r = 1.91 + tier * 0.46,
          h = 0.32 + tier * 0.288
        const x = r * Math.sin(a),
          z = r * Math.cos(a)
        m.box([x, h * 0.5, z], [r * 0.303, h, 0.43], shade, [0, a, 0])
        m.box([x, h, z], [r * 0.313, 0.122, 0.46], stone, [0, a, 0])
      }
  }
  for (const x of [-2, -1, 0, 1, 2]) {
    m.box([x, 0.147, -1.72], [0.52, 0.31, 0.52], shade)
    m.pole([x, 1.405, -1.72], 0.164, 2.39, stone)
    for (const y of [0.32, 2.48]) {
      m.pole([x, y, -1.72], 0.22, 0.127, stone)
      m.pole([x, y + 0.075, -1.72], 0.226, 0.052, gold)
    }
    m.box([x, 2.69, -1.72], [0.493, 0.206, 0.454], stone)
  }
  m.box([0, 2.94, -1.72], [4.91, 0.37, 0.61], stone)
  m.box([0, 2.97, -1.394], [4.88, 0.162, 0.052], blue)
  for (let i = -9; i <= 9; i++) m.box([i * 0.248, 2.97, -1.356], [0.093, 0.095, 0.031], gold, [0, 0, 0.785])
  m.triangle([-2.52, 3.124, -1.71], [0, 3.856, -1.71], [2.52, 3.124, -1.71], '#af6645')
  for (const s of [-1, 1]) {
    m.box([s * 1.29, 3.486, -1.72], [2.79, 0.14, 0.814], '#cb6a3c', [0, 0, -s * 0.283])
    m.box([s * 1.29, 3.486, -1.28], [2.79, 0.118, 0.063], stone, [0, 0, -s * 0.283])
  }
  m.rock([0, 3.38, -1.46], [0.259, 0.252, 0.085], gold)
  // Olive tree, amphorae and the speaker's scroll.
  m.pole([-2.5, 1.22, -0.72], 0.139, 2.6, '#775045', 0.16)
  for (let i = 0; i < 10; i++) {
    m.rock(
      [-2.62 + 0.58 * Math.sin(i * 2), 2.63 + 0.36 * Math.cos(i), -0.72 + 0.48 * Math.cos(i * 2)],
      [0.67, 0.492, 0.699],
      ['#618344', '#829b49', '#b4bd53'][i % 3],
    )
  }
  for (const x of [1.48, 1.94]) {
    m.rock([x, 0.325, 1.56], [0.254, 0.387, 0.254], '#b8562b')
    m.pole([x, 0.343, 1.56], 0.246, 0.146, '#563046')
    m.pole([x, 0.664, 1.56], 0.117, 0.189, '#e0803a')
    m.pole([x, 0.768, 1.56], 0.153, 0.057, shade)
  }
  m.pole([0.68, 0.382, 0.605], 0.233, 0.754, shade)
  m.box([0.68, 0.787, 0.605], [1.04, 0.123, 0.587], stone)
  m.box([0.68, 0.872, 0.605], [0.814, 0.018, 0.39], '#ffd681')
  for (const side of [-1, 1]) m.box([0.68 + 0.376 * side, 0.934, 0.605], [0.112, 0.115, 0.447], gold)
  for (let i = 0; i < 4; i++) m.box([0.68, 0.891, 0.48 + i * 0.076], [0.449, 0.01, 0.022], '#775045')
  return m.mesh()
}
