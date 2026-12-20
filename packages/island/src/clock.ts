import * as T from 'three'
import { Model } from './forms'
import type { IslandTime } from './time'

// Both faces run clockwise as viewed from outside the tower.
export function towerClock(x: number, z: number) {
  const tower = new T.Group()
  tower.position.set(x, 2, z)
  const dials = [-1, 1].map((side) => {
    const face = new T.Group()
    face.rotation.y = side < 0 ? Math.PI : 0
    tower.add(face)
    const hand = (length: number, width: number, depth: number) => {
      const m = new Model()
      m.box([0, length / 2 - 0.026, 0], [width, length + 0.052, 0.018], '#382442')
      m.gem([0, length, 0], [width, 0.046, 0.024], '#752537')
      const arm = m.mesh(true)
      arm.position.z = depth
      face.add(arm)
      return arm
    }
    return { hour: hand(0.18, 0.046, 0.751), minute: hand(0.277, 0.03, 0.775) }
  })
  const trim = new Model()
  for (const side of [-1, 1]) {
    trim.rock([0, 0, 0.8 * side], [0.049, 0.049, 0.032], '#f89d21')
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16
      trim.box([Math.sin(a) * 0.485, Math.cos(a) * 0.485, side * 0.67], [0.099, 0.028, 0.028], '#e2a343', [
        0,
        0,
        -a,
      ])
    }
  }
  // A miniature orrery above the dial, winding up with the chime.
  const orbits = new Model()
  for (let i = 0; i < 64; i++) {
    const a = (i * Math.PI) / 32
    orbits.box([Math.sin(a) * 0.875, 0, Math.cos(a) * 0.875], [0.09, 0.016, 0.014], '#f2b653', [0, a, 0])
    if (i % 8 === 0)
      orbits.gem([Math.sin(a) * 0.875, 0, Math.cos(a) * 0.875], [0.042, 0.073, 0.042], '#ffef9d')
  }
  orbits.rock([0.875, 0, 0], [0.13, 0.13, 0.13], '#ffe46b')
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5
    orbits.gem([0.875 + Math.sin(a) * 0.156, Math.cos(a) * 0.156, 0], [0.028, 0.068, 0.03], '#ffba39', -a)
  }
  orbits.rock([-0.875, 0, 0], [0.117, 0.117, 0.117], '#baf6ff')
  const wheel = orbits.mesh(true)
  wheel.position.y = 1.57
  wheel.rotation.order = 'ZXY'
  wheel.rotation.z = 0.37
  tower.add(wheel, trim.mesh())
  return {
    tower,
    set(time: IslandTime) {
      for (const { hour, minute } of dials) {
        hour.rotation.z = -time.hourAngle
        minute.rotation.z = -time.minuteAngle
      }
    },
    tick(t: number, ring: number) {
      wheel.rotation.y = t * 0.13 + ring * Math.PI * 2
      wheel.scale.setScalar(1 + Math.sin(Math.PI * ring) * 0.76)
    },
  }
}
