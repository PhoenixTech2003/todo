import * as T from 'three'
import { Model, glow, randomSequence } from './forms'

export const cabinX = -1.72
export const cabinZ = -2.04
export const cabinAngle = 0.48

export function cabin(halo: T.Texture) {
  const house = new T.Group()
  house.position.set(cabinX, 0, cabinZ)
  house.rotation.y = cabinAngle
  const wall = new Model()
  const light = new Model()
  const random = randomSequence(779)
  const wood = '#763c34',
    trim = '#502737',
    gold = '#ffc375'
  wall.box([0, 0.17, 0], [3.26, 0.34, 2.58], '#695570')
  wall.box([0, 1.17, 0], [3, 1.8, 2.4], wood)
  for (let i = 0; i < 10; i++) {
    wall.box([0, 0.37 + i * 0.18, 0], [3.06, 0.17, 2.46], i % 3 ? '#cb7441' : '#b55b36')
  }
  for (const side of [-1, 1]) {
    for (const z of [-1.22, 1.22]) wall.box([side * 1.5, 1.15, z], [0.18, 1.95, 0.18], trim)
    wall.triangle([-1.56, 2, side * 1.23], [1.56, 2, side * 1.23], [0, 3.76, side * 1.23], '#f3b269')
    wall.box([0, 2, side * 1.27], [3.19, 0.17, 0.16], wood)
    wall.box([side * 0.8, 2.47, 1.26], [0.12, 0.91, 0.11], wood)
    // Overlapping courses of clay roof tiles.
    const slope = side * -0.835
    wall.box([side * 0.93, 2.77, 0], [2.85, 0.2, 3.25], trim, [0, 0, slope])
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 9; j++) {
        const shade = ['#b43a39', '#ca3b32', '#d84a32', '#e45336'][Math.floor(random() * 4)]
        wall.box(
          [side * (0.22 + i * 0.234), 3.78 - i * 0.258, (j - 4) * 0.355],
          [0.42, 0.125, 0.351],
          shade,
          [0, 0, slope + side * 0.065],
        )
      }
    }
    for (const z of [-1.61, 1.61]) {
      wall.box([side * 0.97, 2.8, z], [3.06, 0.2, 0.18], wood, [0, 0, slope])
      wall.box([side * 0.98, 2.84, z * 1.064], [3.08, 0.055, 0.04], gold, [0, 0, slope])
    }
    wall.box([side * 1.9, 1.68, 0], [0.17, 0.22, 3.4], wood)
    for (const z of [-0.63, 0.58]) {
      wall.box([side * 1.54, 1.08, z], [0.13, 1.02, 0.85], trim)
      light.box([side * 1.615, 1.1, z], [0.03, 0.8, 0.66], '#ffbc54')
      wall.box([side * 1.65, 1.1, z], [0.08, 0.9, 0.064], wood)
      wall.box([side * 1.65, 1.17, z], [0.08, 0.06, 0.75], wood)
      wall.box([side * 1.64, 0.59, z], [0.29, 0.12, 1], wood)
      glow(house, halo, [side * 1.75, 1.1, z], 1.95, '#ff8a25', 0.44)
    }
  }
  wall.box([0, 3.96, 0], [0.24, 0.16, 3.53], '#ff8544')
  wall.box([-0.94, 3.25, -0.61], [0.47, 1.64, 0.46], '#845362')
  for (let i = 0; i < 7; i++) wall.box([-0.94, 3.1 + i * 0.16, -0.61], [0.49, 0.025, 0.48], '#603e52')
  wall.box([-0.94, 4.15, -0.61], [0.65, 0.22, 0.62], trim)

  // Porch, door and attic window.
  wall.box([0, 0.25, 1.6], [3.16, 0.17, 0.82], wood)
  for (let i = 0; i < 3; i++) wall.box([0, 0.25 - 0.09 * i, 2.08 + 0.18 * i], [1.25, 0.1, 0.23], '#c07b51')
  wall.box([0, 1.1, 1.29], [0.92, 1.56, 0.18], trim)
  wall.box([0, 1.07, 1.4], [0.7, 1.45, 0.08], '#487984')
  light.box([0, 1.4, 1.455], [0.44, 0.44, 0.04], '#ffdc68', [0, 0, 0.785])
  wall.rock([0.23, 0.9, 1.49], [0.07, 0.07, 0.07], gold)
  wall.rock([0, 2.73, 1.28], [0.51, 0.51, 0.1], wood)
  light.rock([0, 2.73, 1.37], [0.4, 0.4, 0.07], '#ffcd51')
  wall.box([0, 2.73, 1.45], [0.07, 0.82, 0.05], wood)
  wall.box([0, 2.73, 1.45], [0.8, 0.07, 0.05], wood)
  glow(house, halo, [0, 2.75, 1.49], 1.9, '#ff8910', 0.52)
  for (const side of [-1, 1]) {
    const x = side * 1
    wall.box([x, 1.28, 1.27], [0.87, 0.98, 0.19], trim)
    light.box([x, 1.27, 1.38], [0.68, 0.78, 0.04], '#ffcd58')
    wall.box([x, 1.27, 1.43], [0.064, 0.84, 0.07], wood)
    wall.box([x, 1.27, 1.43], [0.73, 0.064, 0.07], wood)
    wall.box([x, 0.82, 1.48], [0.94, 0.18, 0.3], '#8c4331')
    for (let i = 0; i < 6; i++) {
      const dx = x - 0.35 + i * 0.14
      wall.rock([dx, 0.95, 1.54], [0.12, 0.12, 0.13], '#5b923e')
      wall.rock([dx, 1.01 + random() * 0.13, 1.61], [0.075, 0.073, 0.065], i % 2 ? '#ff695f' : '#ffde57')
    }
    glow(house, halo, [x, 1.37, 1.54], 2, '#ff981e', 0.56)
    wall.pole([side * 1.46, 0.62, 1.95], 0.078, 0.7, trim)
    wall.box([side * 1.46, 0.91, 1.65], [0.14, 0.09, 0.75], wood)
    light.rock([side * 1.46, 1, 1.95], [0.087, 0.095, 0.087], '#ffda67')
  }
  // Each side of the roof fills with warm lights as today's quests are cleared.
  const bulbs = new Model()
  const lights: T.Sprite[] = []
  for (let i = 0; i < 8; i++) {
    for (const side of [-1, 1]) {
      const x = (0.18 + i * 0.24) * side,
        y = 3.84 - Math.abs(x) * 1.1
      wall.pole([x, y, 1.68], 0.018, 0.19, trim)
      bulbs.rock([x, y - 0.107, 1.68], [0.073, 0.083, 0.073], '#fff395')
      lights.push(glow(house, halo, [x, y - 0.11, 1.77], 0.78, '#ff951b', 0.97))
    }
  }
  const lit = bulbs.mesh(true)
  house.add(wall.mesh(), light.mesh(true), lit)
  return {
    house,
    progress(fraction: number) {
      const count = Math.round(8 * fraction) * 2
      lit.geometry.setDrawRange(0, (lit.geometry.getAttribute('position').count * count) / lights.length)
      lights.forEach((light, i) => (light.visible = i < count))
    },
  }
}
