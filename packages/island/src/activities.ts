import * as T from 'three'
import { Model } from './forms'

// A woven cushion and concentric ripples that follow the player's breathing.
export function meditation(x: number, z: number) {
  const seat = new T.Group()
  seat.position.set(x, 0.41, z)
  const m = new Model()
  m.pole([0, -0.1, 0], 0.856, 0.32, '#445574')
  m.pole([0, 0.077, 0], 0.824, 0.069, '#c5ac7c')
  m.pole([0, 0.132, 0], 0.731, 0.116, '#267377')
  m.pole([0, 0.197, 0], 0.717, 0.019, '#ffd479')
  m.pole([0, 0.215, 0], 0.676, 0.027, '#369191')
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5
    m.gem([0.713 * Math.sin(a), 0.239, 0.713 * Math.cos(a)], [0.073, 0.048, 0.064], '#fff0ab')
  }
  seat.add(m.mesh())
  const rings = [0, 1, 2].map(() => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.969, 1, 60),
      new T.MeshBasicMaterial({
        color: '#fff7a0',
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    ring.rotation.x = -Math.PI / 2
    seat.add(ring)
    return ring
  })
  function breathe(t: number, strength: number) {
    rings.forEach((ring, i) => {
      const f = (t * 0.19 + i / 3) % 1
      ring.position.y = 0.202 + f * 0.85
      ring.scale.setScalar(0.821 + f * (0.644 + strength * 0.62))
      ring.material.opacity = Math.sin(f * Math.PI) * 0.69
    })
  }
  return { seat, breathe }
}

export function watering() {
  const drops = new T.Group()
  const stream = Array.from({ length: 32 }, (_, i) => {
    const m = new Model()
    m.gem([0, 0, 0], [0.022, 0.049, 0.023], i % 2 ? '#6ae7ff' : '#e0ffff')
    const droplet = m.mesh(true)
    drops.add(droplet)
    return droplet
  })
  const start = new T.Vector3()
  function pour(elapsed: number, spout: (v: T.Vector3) => T.Vector3, x: number, z: number) {
    drops.visible = elapsed > 0.2 && elapsed < 1.96
    if (!drops.visible) return
    spout(start)
    stream.forEach((d, i) => {
      const f = (elapsed * 2.46 + i * 0.618) % 1
      d.visible = elapsed > 0.2 + f * 0.406 && elapsed < 1.55 + f * 0.406
      const endX = x + Math.cos(i * 2.5) * 0.56,
        endZ = z + Math.sin(i * 1.9) * 0.46
      d.position.set(
        start.x + (endX - start.x) * f,
        start.y + (0.38 - start.y) * f * f + 0.27 * f * (1 - f),
        start.z + (endZ - start.z) * f,
      )
      d.rotation.z = -Math.atan2(endX - start.x, 2 * f * (0.38 - start.y) + 0.27 - 0.54 * f)
    })
  }
  return { drops, pour }
}
