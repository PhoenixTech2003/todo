import type { Stage } from './progression'
import * as T from 'three'
import { Model } from './forms'

export function gardenSummary(stages: Stage[]) {
  if (!stages.length) return 'Start a habit to grow your garden'
  const count = (stage: Stage) => stages.filter((s) => s === stage).length
  return [
    [count('bloom'), 'in bloom'],
    [count('green') + count('sprout'), 'growing'],
    [count('wilt'), 'wilting'],
    [count('rot'), 'decaying'],
  ]
    .filter(([n]) => n)
    .map(([n, label]) => n + ' ' + label)
    .join(' · ')
}

// Distribute the whole bed across habits. For larger collections, a struggling
// habit remains visible even when it shares its plot with a healthy one.
export function plots(stages: Stage[]) {
  const rank: Stage[] = ['bloom', 'green', 'sprout', 'wilt', 'rot']
  return Array.from({ length: 15 }, (_, i) => {
    if (!stages.length) return 'sprout'
    const start = Math.floor((i * stages.length) / 15)
    const end = Math.floor(((i + 1) * stages.length) / 15)
    let stage = stages[start]
    for (let j = start + 1; j < end; j++) if (rank.indexOf(stages[j]) > rank.indexOf(stage)) stage = stages[j]
    return stage
  })
}

function butterfly(color: string) {
  const insect = new T.Group()
  const wings = [-1, 1].map((s) => {
    const m = new Model()
    m.gem([0.077 * s, 0, 0.029], [0.098, 0.015, 0.072], '#311e52')
    m.gem([0.071 * s, 0, 0.021], [0.078, 0.021, 0.058], color)
    m.gem([0.052 * s, 0, -0.052], [0.052, 0.018, 0.05], color)
    m.rock([0.12 * s, 0.014, 0.052], [0.018, 0.008, 0.015], '#fff5c9')
    return m.mesh(true)
  })
  insect.add(...wings)
  return {
    insect,
    fly(t: number, lift: number) {
      const flap = 0.39 + Math.sin(t * 19) * 0.74
      wings[0].rotation.z = -flap
      wings[1].rotation.z = flap
      insect.position.set(
        Math.sin(t * 1.7) * 0.84,
        0.99 + Math.sin(t * 3.6) * 0.13 + lift,
        Math.cos(t * 1.1) * 0.53,
      )
      insect.rotation.y = Math.atan2(Math.cos(t * 1.7), -Math.sin(t * 1.1))
    },
  }
}

export function garden(x: number, z: number) {
  const plants = new T.Group()
  plants.position.set(x, 0.25, z)
  const visitors = [butterfly('#43ecff'), butterfly('#ffae36')]
  for (const { insect } of visitors) plants.add(insect)
  const leaves = new Model()
  for (let i = 0; i < 5; i++)
    leaves.gem(
      [Math.sin(i * 4) * 0.78, 0, Math.cos(i * 7) * 0.47],
      [0.047, 0.016, 0.087],
      i % 2 ? '#bb582b' : '#98532c',
    )
  const litter = leaves.mesh()
  litter.castShadow = false
  plants.add(litter)
  let flowers: ReturnType<Model['mesh']> | undefined
  let growth = 1
  let previous: Stage[] = []
  function grow(stages: Stage[]) {
    const bed = plots(stages)
    if (bed.every((stage, i) => stage === previous[i])) return
    if (previous.length && bed.some((stage, i) => stage === 'bloom' && previous[i] !== stage)) growth = 0
    previous = bed
    const healthy = bed.filter((s) => s === 'green' || s === 'bloom').length
    visitors[0].insect.visible = healthy > 0
    visitors[1].insect.visible = healthy >= 10
    litter.visible = bed.includes('rot')
    const m = new Model()
    bed.forEach((stage, i) => {
      const row = i % 3
      const px = (Math.floor(i / 3) - 2) * 0.34,
        pz = (row - 1) * 0.39
      const dry = stage === 'wilt' || stage === 'rot'
      const rotten = stage === 'rot'
      const leaf = rotten ? '#733930' : dry ? '#ca7b28' : '#79ce3a'
      const shade = rotten ? '#3e292c' : dry ? '#ac4f24' : '#269b53'
      const h = (stage === 'sprout' ? 0.13 : rotten ? 0.18 : dry ? 0.28 : 0.46) + ((i * 7) % 5) * 0.03
      m.rock([px, 0.02, pz], [0.19, 0.058, 0.21], rotten ? '#36212c' : dry ? '#955639' : '#544129')
      m.pole([px, h / 2, pz], 0.02, h, shade)
      for (const s of [-1, 1]) {
        m.gem([px + s * 0.078, h * 0.45, pz], [0.074, 0.155, 0.074], leaf, s * (dry ? 1.05 : -0.86))
        m.gem([px + s * 0.028, h * 0.38, pz + s * 0.085], [0.089, 0.115, 0.098], shade, s * 0.46)
      }
      if (dry) {
        const s = i % 2 ? 1 : -1
        m.pole([px + s * 0.05, h, pz], 0.018, 0.136, shade, s * 1.34)
        m.gem([px + s * 0.112, h - 0.05, pz], [0.076, 0.096, 0.073], rotten ? '#522834' : '#c46b2d', s * 0.3)
        m.gem([px - s * 0.1, 0.066, pz + 0.12], [0.049, 0.09, 0.026], leaf, 1.48)
      } else if (stage === 'bloom' && row === 0) {
        // Tomato vines on stakes in the back row.
        m.pole([px, h * 0.586, pz - 0.06], 0.021, h * 1.18, '#9c602c')
        for (const side of [-1, 1]) {
          m.rock(
            [px + 0.074 * side, h - 0.063 * side, pz + 0.046],
            [0.093, 0.088, 0.09],
            side === 1 ? '#ff5836' : '#f79415',
          )
          m.gem([px + 0.074 * side, h + 0.088 - 0.063 * side, pz + 0.046], [0.076, 0.027, 0.066], '#598534')
        }
      } else if (stage === 'bloom' && i % 6 === 2) {
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3
          m.rock(
            [px + 0.069 * Math.sin(a), 0.165, pz + 0.063 * Math.cos(a)],
            [0.112, 0.146, 0.112],
            k % 2 ? '#ffa51b' : '#f68219',
          )
        }
        m.pole([px, 0.32, pz], 0.037, 0.15, '#739636')
        m.gem([px, h, pz], [0.131, 0.052, 0.108], leaf, 0.6)
      } else if (stage === 'bloom') {
        const petal = ['#ff6095', '#fff3cf', '#ffb123'][row]
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3
          m.rock(
            [px + 0.097 * Math.cos(a), h + 0.075 * Math.sin(a), pz - 0.063 * Math.sin(a)],
            [0.073, 0.07, 0.078],
            petal,
          )
        }
        m.rock([px, h + 0.052, pz + 0.055], [0.071, 0.064, 0.069], '#ffb50e')
      } else m.gem([px, h, pz], [0.087, 0.116, 0.085], '#bade3d')
    })
    if (flowers) {
      plants.remove(flowers)
      flowers.geometry.dispose()
      flowers.material.dispose()
    }
    flowers = m.mesh()
    plants.add(flowers)
  }
  function flutter(t: number, lift: number, dt: number) {
    growth = Math.min(1, growth + dt * 0.86)
    if (flowers)
      flowers.scale.y =
        0.44 + 0.56 * (1 - (1 - growth) ** 3) + Math.sin(growth * Math.PI) * 0.21 + lift * 0.135
    visitors.forEach(({ insect, fly }, i) => {
      if (insect.visible) fly(t + i * 2.7, lift)
    })
    if (litter.visible) {
      litter.position.y = 0.11 + 0.6 * (1 - ((t * 0.46) % 1)) ** 2
      litter.rotation.y = t * 0.63
      litter.rotation.x = 0.2 * Math.cos(t * 4)
    }
  }
  return { plants, grow, flutter }
}
