import { CalendarDays, Flame, Home, Inbox, Landmark, ScrollText, Sprout } from 'lucide-react'
import { cabinX, cabinZ } from './cabin'
import { Model } from './forms'

// The same measurements place each model, its hit area and its keyboard prompt.
export const landmarks = [
  {
    name: 'Cabin',
    title: 'Workspaces',
    path: '/dashboard',
    icon: Home,
    x: cabinX,
    z: cabinZ,
    height: 3.9,
    radius: 1.72,
  },
  {
    name: 'Temple',
    title: 'Stoic',
    path: '/stoic',
    icon: Landmark,
    x: -4.94,
    z: -0.49,
    height: 2.1,
    radius: 0.84,
  },
  { name: 'Campfire', title: 'Focus', path: '/focus', icon: Flame, x: -2.93, z: 1.67, height: 1.1, radius: 0.78 },
  {
    name: 'Quest board',
    title: 'Today',
    path: '/today',
    icon: ScrollText,
    x: -1.91,
    z: 3.59,
    height: 1.42,
    radius: 0.68,
  },
  { name: 'Mailbox', title: 'Inbox', path: '/inbox', icon: Inbox, x: 0.93, z: 3.31, height: 1.29, radius: 0.38 },
  {
    name: 'Clock tower',
    title: 'Calendar',
    path: '/calendar',
    icon: CalendarDays,
    x: 4.07,
    z: -1.79,
    height: 3.63,
    radius: 0.75,
  },
  {
    name: 'Garden',
    title: 'Habits',
    path: '/habits',
    icon: Sprout,
    x: 4.23,
    z: 1.96,
    height: 0.87,
    radius: 0.83,
  },
] as const
export type Place = (typeof landmarks)[number]

export function nearby(x: number, z: number) {
  let closest: Place | undefined
  let distance = 1.12
  for (const place of landmarks) {
    const d = Math.hypot(place.x - x, place.z - z) - place.radius
    if (d < distance) {
      distance = d
      closest = place
    }
  }
  return closest
}

export function buildLandmarks(m: Model, bright: Model) {
  const timber = '#753833',
    pine = '#ad5f36',
    gold = '#ffae39',
    cream = '#ffe6b1'
  const flowers = new Model()
  for (const { path, x, z } of landmarks) {
    switch (path) {
      case '/inbox':
        m.pole([x, 0.47, z], 0.079, 0.94, timber)
        m.box([x, 0.74, z], [0.63, 0.11, 0.51], pine)
        m.box([x, 0.98, z], [0.52, 0.43, 0.47], '#db3130')
        m.rock([x, 1.15, z], [0.287, 0.167, 0.26], '#ef4834')
        m.box([x, 1.04, z + 0.249], [0.38, 0.07, 0.04], '#682d38')
        m.box([x, 0.95, z + 0.29], [0.28, 0.17, 0.035], cream, [0.3, 0, 0])
        m.pole([x + 0.3, 1.23, z], 0.027, 0.49, '#522d3b')
        m.box([x + 0.39, 1.43, z], [0.21, 0.13, 0.05], gold)
        break
      case '/today':
        for (const side of [-1, 1]) m.pole([x + side * 0.46, 0.64, z], 0.058, 1.32, timber)
        m.box([x, 0.92, z], [1.27, 0.79, 0.15], timber)
        m.box([x, 0.92, z + 0.087], [1.16, 0.68, 0.035], pine)
        for (const [dx, dy, r] of [
          [-0.32, 0.98, 0.12],
          [0.03, 0.89, -0.09],
          [0.35, 0.99, -0.17],
        ]) {
          m.box([x + dx, dy, z + 0.12], [0.271, 0.39, 0.025], cream, [0, 0, r])
          m.rock([x + dx, dy + 0.145, z + 0.15], [0.036, 0.036, 0.036], '#b93930')
          for (const h of [0, -0.08]) m.box([x + dx, dy + h, z + 0.14], [0.17, 0.024, 0.01], pine, [0, 0, r])
        }
        m.box([x, 1.38, z], [1.47, 0.14, 0.43], '#436671', [0.2, 0, 0])
        break
      case '/calendar':
        m.box([x, 1.24, z], [1.08, 2.48, 1.05], '#edba7c')
        for (const side of [-1, 1])
          for (const facing of [-1, 1]) {
            m.box([x + side * 0.5, 1.28, z + facing * 0.51], [0.12, 2.55, 0.12], timber)
          }
        for (const h of [0.15, 1.4, 2.55]) m.box([x, h, z], [1.29, 0.17, 1.27], timber)
        m.box([x, 0.69, z + 0.55], [0.59, 1.21, 0.1], '#486174')
        m.rock([x + 0.16, 0.62, z + 0.62], [0.055, 0.055, 0.055], gold)
        m.cone([x, 3.04, z], 1.04, 1.03, '#315473')
        m.gem([x, 3.61, z], [0.099, 0.18, 0.099], gold)
        for (const side of [-1, 1]) {
          m.rock([x, 2, z + 0.57 * side], [0.517, 0.517, 0.13], timber)
          bright.rock([x, 2, z + 0.64 * side], [0.451, 0.451, 0.088], '#ffdf92')
          for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6
            m.box(
              [x + Math.sin(a) * 0.345, 2 + Math.cos(a) * 0.345, z + 0.731 * side],
              [0.033, 0.071, 0.02],
              timber,
              [0, 0, -a],
            )
          }
          m.box([x - 0.067, 2.063, z + 0.742 * side], [0.047, 0.235, 0.023], timber, [0, 0, 0.78])
          m.box([x + 0.111, 2.071, z + 0.742 * side], [0.046, 0.307, 0.023], timber, [0, 0, -1.02])
        }
        break
      case '/stoic':
        for (let i = 0; i < 3; i++)
          m.box([x, 0.075 + i * 0.14, z], [1.94 - i * 0.17, 0.15, 1.61 - i * 0.16], '#bcabc6')
        for (const dx of [-0.61, 0, 0.61])
          for (const dz of [-0.47, 0.47]) {
            m.pole([x + dx, 0.92, z + dz], 0.112, 1.12, '#ffe1bc')
            m.box([x + dx, 1.43, z + dz], [0.29, 0.14, 0.3], cream)
          }
        m.box([x, 1.53, z], [1.89, 0.14, 1.58], '#dcc0ab')
        for (const s of [-1, 1]) {
          m.triangle(
            [x - 0.98, 1.58, z + 0.77 * s],
            [x, 2.05, z + 0.77 * s],
            [x + 0.98, 1.58, z + 0.77 * s],
            '#d79055',
          )
          m.box([x + s * 0.49, 1.85, z], [1.23, 0.119, 1.71], '#597382', [0, 0, -s * 0.45])
        }
        bright.gem([x, 1.78, z + 0.8], [0.11, 0.14, 0.06], '#ffe588')
        break
      case '/habits':
        for (let i = 0; i < 3; i++) {
          const row = z + i * 0.39 - 0.4
          m.box([x, 0.12, row], [1.83, 0.24, 0.39], pine)
          m.box([x, 0.24, row], [1.73, 0.05, 0.32], '#633438')
          for (let j = -2; j <= 2; j++) {
            const px = x + j * 0.338
            for (const s of [-1, 1]) m.gem([px + s * 0.069, 0.36, row], [0.08, 0.16, 0.09], '#76b128', s * -0.8)
            flowers.pole([px, 0.48, row], 0.022, 0.41, '#538138')
            const petal = ['#ff6686', '#fff095', '#ffa23b'][i]
            for (let k = 0; k < 5; k++)
              flowers.rock(
                [px + 0.081 * Math.cos(k * 1.256), 0.67 + 0.075 * Math.sin(k * 1.256), row],
                [0.067, 0.077, 0.068],
                petal,
              )
            flowers.rock([px, 0.67, row + 0.055], [0.064, 0.064, 0.066], gold)
          }
        }
    }
  }
  const blooms = flowers.mesh()
  return {
    blooms,
    grow(checkIns: number) {
      // Each check-in opens another patch of flowers, up to a full bed.
      blooms.geometry.setDrawRange(
        0,
        (blooms.geometry.getAttribute('position').count / 15) * Math.min(15, checkIns * 3),
      )
    },
  }
}
