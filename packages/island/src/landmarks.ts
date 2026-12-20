import { CalendarDays, Flame, Home, Inbox, Landmark, ScrollText, Sprout } from 'lucide-react'
import { cabinX, cabinZ } from './cabin'
import { towerClock } from './clock'
import { garden } from './garden'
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
    name: 'Agora',
    title: 'Stoic',
    path: '/stoic',
    icon: Landmark,
    x: -5.69,
    z: -0.64,
    height: 2.1,
    radius: 0.84,
  },
  {
    name: 'Campfire',
    title: 'Focus',
    path: '/focus',
    icon: Flame,
    x: -3.74,
    z: 1.83,
    height: 1.1,
    radius: 0.78,
  },
  {
    name: 'Quest board',
    title: 'Today',
    path: '/today',
    icon: ScrollText,
    x: -1.73,
    z: 4.18,
    height: 1.42,
    radius: 0.68,
  },
  {
    name: 'Mailbox',
    title: 'Inbox',
    path: '/inbox',
    icon: Inbox,
    x: 1.04,
    z: 3.94,
    height: 1.29,
    radius: 0.38,
  },
  {
    name: 'Clock tower',
    title: 'Calendar',
    path: '/calendar',
    icon: CalendarDays,
    x: 4.63,
    z: -2.24,
    height: 3.63,
    radius: 0.75,
  },
  {
    name: 'Garden',
    title: 'Habits',
    path: '/habits',
    icon: Sprout,
    x: 4.89,
    z: 2.28,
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
  const notices = new Model()
  const dial = landmarks.find((p) => p.path === '/calendar')!
  const clock = towerClock(dial.x, dial.z)
  const bed = landmarks.find((place) => place.path === '/habits')!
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
          notices.box([x + dx, dy, z + 0.12], [0.271, 0.39, 0.025], cream, [0, 0, r])
          notices.rock([x + dx, dy + 0.145, z + 0.15], [0.036, 0.036, 0.036], '#b93930')
          for (const h of [0, -0.08])
            notices.box([x + dx, dy + h, z + 0.14], [0.17, 0.024, 0.01], pine, [0, 0, r])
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
        }
        break
      case '/stoic':
        for (let i = 0; i < 3; i++)
          m.pole([x, 0.035 + i * 0.09, z], 1.005 - i * 0.08, 0.094, i === 1 ? '#b89c94' : '#ffdfbd')
        for (const dx of [-0.76, -0.26, 0.26, 0.76]) {
          m.pole([x + dx, 0.86, z - 0.31], 0.09, 1.31, '#fff2cd')
          for (const y of [0.34, 1.443]) m.box([x + dx, y, z - 0.31], [0.24, 0.129, 0.25], cream)
        }
        m.box([x, 1.56, z - 0.31], [1.99, 0.178, 0.56], '#30658a')
        for (let i = -4; i <= 4; i++)
          m.box([x + 0.201 * i, 1.56, z - 0.021], [0.075, 0.075, 0.041], gold, [0, 0, 0.785])
        m.triangle([x - 1, 1.65, z - 0.25], [x, 2.06, z - 0.25], [x + 1, 1.65, z - 0.25], '#f7d5ac')
        for (const s of [-1, 1]) {
          m.box([x + s * 0.51, 1.862, z - 0.32], [1.16, 0.103, 0.794], '#cb6032', [0, 0, -s * 0.392])
          for (let i = 0; i < 4; i++) {
            const a = s * (0.55 + i * 0.39)
            m.box([x + 0.8 * Math.sin(a), 0.338, z + 0.8 * Math.cos(a)], [0.29, 0.213, 0.23], cream, [
              0,
              a,
              0,
            ])
          }
        }
        bright.gem([x, 1.78, z - 0.18], [0.115, 0.138, 0.061], gold)
        break
      case '/habits':
        for (let i = 0; i < 3; i++) {
          const row = z + i * 0.39 - 0.4
          m.box([x, 0.12, row], [1.83, 0.24, 0.39], pine)
          m.box([x, 0.24, row], [1.73, 0.05, 0.32], '#633438')
        }
    }
  }
  return { ...garden(bed.x, bed.z), notices: notices.mesh(), clock }
}
