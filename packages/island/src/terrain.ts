import * as T from 'three'
import { landmarks, buildLandmarks } from './landmarks'
import { Model, glow, randomSequence } from './forms'
import type { Point } from './forms'
import { cabin, cabinAngle, cabinX, cabinZ } from './cabin'

export const radius = 7.25,
  depth = 5.65
export const river = (z: number) => 2.18 + Math.sin(z * 1.42) * 0.32
const bank = 0.8
const bridgeZ = 0.45
export const edge = (x: number) => depth * Math.sqrt(1 - (x / radius) ** 2)
const pines = [
  [-6.34, -2.11, 2.7],
  [-5.26, -2.51, 4.1],
  [-4.11, -3.54, 3.05],
  [-2.76, -4.37, 3.6],
  [-0.92, -4.72, 2.5],
  [0.29, -4.42, 3.8],
  [1.4, -4.19, 2.3],
  [3.85, -3.67, 2.83],
  [5.65, -1.83, 2.8],
  [6.37, -0.73, 2.25],
  [6.43, 1.23, 1.74],
  [-6.52, 1.62, 1.27],
  [-4.89, 2.9, 1.5],
  [3.88, 3.85, 1.08],
]
export const { x: fireX, z: fireZ } = landmarks.find((place) => place.path === '/focus')!

export function walkable(x: number, z: number) {
  if ((x / (radius - 0.32)) ** 2 + (z / (depth - 0.32)) ** 2 > 1) return false
  if (Math.abs(x - river(z)) < bank + 0.13 && Math.abs(z - bridgeZ) > 0.51) return false
  const dx = x - cabinX,
    dz = z - cabinZ
  const c = Math.cos(cabinAngle),
    s = Math.sin(cabinAngle)
  if (Math.abs(dx * c - dz * s) < 1.85 && Math.abs(dx * s + dz * c - 0.4) < 1.89) return false
  for (const place of landmarks) {
    if (place.path === '/dashboard') continue
    const distance = Math.hypot(x - place.x, z - place.z)
    if (distance < place.radius + 0.16) return false
  }
  return !pines.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 0.38)
}

export function floorHeight(x: number, z: number) {
  return Math.abs(z - bridgeZ) < 0.63 ? Math.max(0, 0.33 - 0.17 * (x - 2.3) ** 2) : 0
}

function cliffs(m: Model, rand: () => number) {
  const shades = ['#565078', '#484365', '#454265', '#38365b', '#313052', '#272649']
  const levels = [0, -0.24, -0.61, -1.32, -2.28, -3.22, -3.67]
  const scale = [1, 1.005, 0.99, 0.95, 0.82, 0.54, 0.19]
  const rings = levels.map((y, k) =>
    Array.from({ length: 46 }, (_, i): Point => {
      const a = (i * Math.PI) / 23
      const r = scale[k] + (rand() - 0.5) * (k < 2 ? 0.025 : 0.13)
      return [
        radius * r * Math.cos(a),
        y - rand() * (k === 0 ? 0 : k < 3 ? 0.21 : 0.74),
        depth * r * Math.sin(a),
      ]
    }),
  )
  rings.forEach((ring, k) => {
    ring.forEach((a, i) => {
      const j = (i + 1) % ring.length,
        b = ring[j]
      if (!k) {
        m.triangle([0, 0, 0], a, b, '#89ba54')
        return
      }
      const color = () =>
        k === 1 ? '#629337' : k === 2 ? '#87514b' : shades[Math.min(5, Math.floor(rand() * 3) + k - 3)]
      m.triangle(a, rings[k - 1][i], b, color())
      m.triangle(b, rings[k - 1][i], rings[k - 1][j], color())
      if (k === 3 && !(a[2] > 0 && Math.abs(a[0] - 2.24) < 1.6)) {
        const size = 0.3 + rand() * 0.55
        m.gem([a[0] * 0.97, a[1], a[2] * 0.97], [size, size * 1.69, size], color(), rand() * 0.5 - 0.25)
      }
    })
  })
  for (let i = 0; i < 65; i++) {
    const a = rand() * Math.PI * 2,
      x = radius * Math.cos(a),
      z = depth * Math.sin(a)
    if (Math.abs(x - river(z)) < 1) continue
    const n = 2 + rand() * 9
    for (let j = 0; j < n; j++) {
      const s = 0.21 - j * 0.012
      m.rock(
        [x * 1.01 + 0.09 * Math.sin(j), -0.15 * j - 0.04, z * 1.01],
        [s, s, s],
        j < 2 ? '#81b746' : '#418356',
      )
    }
  }
}

function stream(m: Model, water: Model, rand: () => number) {
  const falls = new Model()
  // Trace each ribbon to the curved lip, then let it fall past the rock.
  const point = (i: number, step: number): Point => {
    const offset = (i / 16 - 0.5) * bank * 2
    const x = river(depth - 0.4) + offset
    const end = edge(x)
    const z = end * (Math.min(step, 40) / 20 - 1)
    return step <= 40
      ? [river(z) + offset, 0.035, z]
      : [river(z) + offset, step === 41 ? -0.18 : -5.3, z + (step === 41 ? 0.26 : 0.53)]
  }
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 42; j++) {
      const a = point(i, j),
        b = point(i + 1, j),
        c = point(i, j + 1),
        d = point(i + 1, j + 1)
      const color =
        j >= 40
          ? ['#9df8ff', '#60d8ff', '#49beff', '#7fefff'][i % 4]
          : i === 0 || i === 15
            ? '#80efef'
            : rand() < 0.5
              ? '#30baca'
              : '#33bfd0'
      const surface = j === 41 ? falls : water
      surface.triangle(a, b, c, color)
      surface.triangle(c, b, d, color)
    }
  }
  const waterfall = falls.mesh(true)
  const colors = waterfall.geometry.getAttribute('color')
  const position = waterfall.geometry.getAttribute('position')
  const rgba = new T.BufferAttribute(new Float32Array(colors.count * 4), 4)
  for (let i = 0; i < colors.count; i++) {
    rgba.setXYZW(i, colors.getX(i), colors.getY(i), colors.getZ(i), position.getY(i) < -5 ? 0 : 1)
  }
  waterfall.geometry.setAttribute('color', rgba)
  waterfall.material.transparent = true
  waterfall.material.depthWrite = false
  waterfall.material.forceSinglePass = true
  for (let i = 0; i < 60; i++) {
    const z = (rand() * 2 - 1) * (depth - 0.95)
    water.box([river(z) + (rand() - 0.5) * 1.4, 0.05, z], [0.09 + rand() * 0.24, 0.01, 0.031], '#a0fcff')
    const x = river(z) + (i % 2 ? -1 : 1) * (bank + rand() * 0.12)
    if (Math.abs(z - bridgeZ) > 0.82) {
      const s = rand() * 0.21 + 0.07
      m.rock([x, 0.034, z], [s, s * 0.8, s * 1.3], i % 3 ? '#819193' : '#afbbc0')
    }
  }
  for (let i = -5; i <= 5; i++) {
    const x = 2.3 + i * 0.254,
      y = floorHeight(x, bridgeZ)
    m.box([x, y - 0.04, bridgeZ], [0.24, 0.12, 1.38 + rand() * 0.09], i % 2 ? '#d7894b' : '#c57843', [
      0,
      0,
      -i * 0.064,
    ])
    for (const side of [-1, 1]) {
      const z = bridgeZ + side * 0.62
      m.box([x, y + 0.43, z], [0.28, 0.08, 0.088], '#a95532', [0, 0, -i * 0.064])
      if (i % 2 === 0) m.pole([x, y + 0.2, z], 0.071, 0.69, '#784634')
    }
  }
  return waterfall
}

export function terrain(halo: T.Texture) {
  const world = new T.Group()
  const land = new Model(),
    bright = new Model()
  const rand = randomSequence(105)
  const choose = (colors: string[]) => colors[Math.floor(rand() * colors.length)]
  cliffs(land, rand)
  world.add(stream(land, bright, rand))

  for (const [x, z, h] of pines) {
    land.pole([x, h * 0.22, z], h * 0.045, h * 0.44, '#60353c')
    const shades =
      rand() < 0.5
        ? ['#18535a', '#167262', '#228563', '#429660']
        : ['#224662', '#1a6269', '#217073', '#28867a']
    for (let i = 0; i < 4; i++) {
      const r = h * (0.26 - i * 0.042)
      land.cone([x, h * (0.39 + i * 0.152), z], r, h * 0.39, shades[i])
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4 + i
        land.gem(
          [x + Math.cos(a) * r * 0.57, h * (0.27 + i * 0.152), z + Math.sin(a) * r * 0.57],
          [r * 0.45, h * (0.13 + rand() * 0.065), r * 0.45],
          shades[i],
        )
      }
    }
  }
  const path = (x: number, z: number) =>
    Math.min(
      Math.abs(x + 0.53 - Math.sin(z * 1.72) * 0.63) + Math.max(0, -z),
      Math.abs(z - 0.58) + Math.max(0, -x, x - 4.43),
      Math.hypot(x - fireX, z - fireZ) * 0.38,
    )
  // Staggered paving, patches of clover, grass tufts and wildflowers.
  for (let i = 0; i < 2400; i++) {
    const x = (rand() * 2 - 1) * radius,
      z = (rand() * 2 - 1) * depth
    if (Math.abs(z) > edge(x) - 0.15 || Math.abs(x - river(z)) < bank) continue
    const d = path(x, z)
    if (d < 0.54) {
      land.rock([x, -0.017, z], [0.29, 0.042, 0.22], choose(['#dba161', '#d09759', '#edb776']), rand() * 4)
    } else if (rand() < 0.37) {
      land.rock([x, -0.04, z], [0.27, 0.051, 0.19], choose(['#9ac550', '#73aa4e', '#7eb142']))
    } else {
      const height = 0.08 + rand() ** 3 * 0.19
      const green = choose(['#689437', '#a8d64b', '#cee550', '#429446'])
      for (let j = -1; j <= 1; j++) {
        land.triangle(
          [x - 0.043, 0.009, z],
          [x + 0.043, 0.009, z],
          [x + j * 0.09, height * (1 - Math.abs(j) * 0.26), z + 0.04],
          green,
        )
      }
      if (rand() < 0.16)
        land.gem([x, height, z], [0.066, 0.058, 0.066], choose(['#fff29b', '#ffae21', '#fffce6', '#fb7ba9']))
    }
  }
  for (let i = 0; i < 83; i++) {
    const a = rand() * 6.28,
      r = 0.82 + 0.15 * rand(),
      x = Math.cos(a) * r * radius,
      z = Math.sin(a) * r * depth
    if (Math.abs(x - river(z)) < 1 || path(x, z) < 0.65) continue
    const size = rand() * 0.53 + 0.21
    const bush = rand() < 0.68
    if (landmarks.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + size * 0.8)) continue
    land.rock(
      [x, 0.13, z],
      [size, size * (bush ? 0.99 : 0.71), size * 0.96],
      bush ? choose(['#549933', '#95be28', '#40894d', '#d5ae27']) : choose(['#72778a', '#978da0', '#595e7e']),
      a,
    )
  }
  for (const [x, z] of [
    [-3.9, 1.2],
    [-2.8, 3.55],
    [0.86, 3.83],
    [3.62, 2.1],
    [4.68, -0.56],
    [-4.38, -0.49],
  ]) {
    for (const n of [0, 1, 2]) {
      const s = 0.16 - n * 0.038,
        dx = x + n * 0.17,
        dz = z + n * 0.11
      land.pole([dx, s * 0.7, dz], s * 0.35, s * 1.4, '#ffe1ae')
      land.rock([dx, s * 1.38, dz], [s, s * 0.82, s], '#f34432')
      land.rock([dx, s * 2.08, dz], [s * 0.33, s * 0.16, s * 0.33], '#fff3d4')
    }
  }
  // Split rail fences and lanterns.
  for (const [x, z, angle] of [
    [-4.65, 3.46, -0.17],
    [3.98, -3.18, -0.44],
  ]) {
    for (let i = 0; i < 4; i++) {
      const dx = Math.cos(angle) * 0.72,
        dz = -Math.sin(angle) * 0.72
      land.box([x + i * dx, 0.34, z + i * dz], [0.14, 0.72, 0.14], '#965333')
      if (i < 3)
        for (const y of [0.24, 0.53]) {
          land.box([x + (i + 0.5) * dx, y, z + (i + 0.5) * dz], [0.74, 0.11, 0.086], '#c68044', [0, angle, 0])
        }
    }
  }
  for (const [x, z] of [
    [-1.55, 1],
    [1.03, -0.33],
    [3.62, 1.43],
  ]) {
    land.pole([x, 0.5, z], 0.063, 1, '#633535')
    land.box([x, 0.92, z], [0.31, 0.07, 0.31], '#4f3441')
    bright.box([x, 1.11, z], [0.23, 0.32, 0.23], '#fff397')
    land.cone([x, 1.37, z], 0.26, 0.24, '#924539')
    glow(world, halo, [x, 1.11, z + 0.14], 1.52, '#ff9215', 0.84)
  }
  for (let i = 0; i < 10; i++) {
    const angle = i * 0.628
    land.rock(
      [fireX + Math.sin(angle) * 0.58, 0.14, fireZ + Math.cos(angle) * 0.58],
      [0.21, 0.17, 0.2],
      '#76616a',
    )
    land.box([fireX, 0.23, fireZ], [0.15, 0.16, 0.93], '#683e36', [0, angle, 0.1])
  }
  const flame = new Model()
  for (let i = 0; i < 8; i++) {
    flame.gem(
      [0.22 * Math.sin(i * 1.57), 0.17 + rand() * 0.17, 0.22 * Math.cos(i * 1.57)],
      [0.21, 0.24 + rand() * 0.38, 0.2],
      i % 2 ? '#ff7412' : '#ffb826',
      rand() - 0.5,
    )
  }
  flame.gem([0, 0.29, 0.23], [0.21, 0.44, 0.18], '#fff870')
  const fire = flame.mesh(true)
  fire.position.set(fireX, 0.28, fireZ)
  const light = new T.PointLight('#ff6d14', 6, 3)
  light.position.set(fireX, 1.09, fireZ)
  const fireGlow = glow(world, halo, [fireX, 0.7, fireZ + 0.28], 3.6, '#ff7823', 0.68)
  const { house, progress } = cabin(halo)
  const { plants, grow, flutter, notices, clock } = buildLandmarks(land, bright)
  world.add(notices, clock.tower, fire, light, land.mesh(), bright.mesh(true), house, plants)
  return { world, fire, fireGlow, light, progress, grow, flutter, notices, clock }
}
