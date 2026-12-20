import * as T from 'three'
import { Model } from './forms'

export const characters = ['Fox', 'Rabbit', 'Panda', 'Black cat'] as const
export type Character = (typeof characters)[number]

export type Pose = 'stand' | 'meditate' | 'sit' | 'write' | 'water'

const dark = '#281f39'
const cream = '#fff2d0'
const coats = {
  Fox: ['#ff7124', '#1dc7b3'],
  Rabbit: ['#fff4ec', '#ed4a84'],
  Panda: ['#fff6df', '#58b341'],
  'Black cat': ['#312c4f', '#ffa524'],
}

function animal(kind: Character) {
  const [fur, scarf] = coats[kind]
  const model = new T.Group()
  const body = new Model(),
    tail = new Model(),
    eyes = new Model(),
    lids = new Model()
  const panda = kind === 'Panda',
    rabbit = kind === 'Rabbit',
    cat = kind === 'Black cat'
  const legs: T.Mesh[] = []
  body.rock([0, 0.46, 0], [panda ? 0.42 : 0.34, 0.33, 0.45], fur)
  body.rock([0, 0.48, 0.31], [0.27, 0.29, 0.22], cream)
  body.rock([0, 0.7, 0.21], [0.41, 0.125, 0.38], scarf)
  body.gem([0, 0.54, 0.56], [0.16, 0.18, 0.04], scarf)
  body.rock([0, 1, 0.24], [panda ? 0.58 : 0.535, 0.45, 0.45], fur)

  for (const s of [-1, 1]) {
    if (panda) {
      body.rock([s * 0.4, 1.34, 0.21], [0.199, 0.21, 0.18], dark)
      body.gem([s * 0.222, 1.052, 0.603], [0.151, 0.187, 0.064], dark, s * 0.5)
    } else if (rabbit) {
      body.gem([s * 0.233, 1.52, 0.2], [0.144, 0.455, 0.136], fur, s * -0.22)
      body.gem([s * 0.245, 1.565, 0.291], [0.082, 0.307, 0.074], '#ff89a0', s * -0.22)
      body.rock([s * 0.328, 0.929, 0.556], [0.093, 0.047, 0.048], '#ff8f9e')
    } else {
      body.gem([s * 0.338, 1.321, 0.19], [0.208, 0.34, 0.156], fur, s * -0.26)
      body.gem([s * 0.35, 1.37, 0.283], [0.125, 0.196, 0.099], cat ? '#ee87ad' : '#643444', s * -0.26)
      if (cat) {
        eyes.rock([s * 0.228, 1.035, 0.622], [0.099, 0.113, 0.062], '#98efcd')
        for (const h of [0, 0.065])
          body.box([s * 0.396, 0.918 - h, 0.579], [0.37, 0.014, 0.018], cream, [0, 0, s * (0.095 - 3 * h)])
      } else body.rock([s * 0.266, 0.889, 0.461], [0.285, 0.164, 0.182], cream)
    }
    for (const half of [-1, 1])
      lids.box(
        [s * 0.228 + half * 0.045, 1.025, cat || panda ? 0.701 : 0.668],
        [0.109, 0.029, 0.032],
        panda ? '#b7a6be' : dark,
        [0, 0, half * 0.25],
      )
    const eyeZ = cat || panda ? 0.665 : 0.626
    eyes.rock([s * 0.228, 1.035, eyeZ], [cat ? 0.034 : 0.055, 0.078, 0.052], '#171326')
    eyes.rock([s * 0.22, 1.06, eyeZ + 0.043], [panda ? 0.031 : 0.016, 0.024, 0.016], '#ffffff')
    for (const z of [-0.22, 0.21]) {
      const leg = new Model()
      leg.pole([0, -0.106, 0], 0.096, 0.242, panda ? dark : kind === 'Fox' ? '#ac4833' : fur)
      leg.rock([0, -0.231, 0.016], [0.111, 0.119, rabbit ? 0.204 : 0.138], rabbit || cat ? cream : dark)
      const foot = leg.mesh()
      foot.position.set(s * 0.165, 0.32, z)
      model.add(foot)
      legs.push(foot)
    }
  }
  const muzzle = cat ? '#544862' : cream
  body.rock([0, 0.893, 0.61], [0.205, 0.15, 0.16], muzzle)
  body.rock([0, 0.951, 0.755], [0.086, 0.064, 0.061], rabbit || cat ? '#fa8096' : dark)
  if (cat) {
    tail.pole([-0.1, 0.16, -0.38], 0.074, 0.56, fur, 0.49)
    tail.pole([-0.23, 0.53, -0.38], 0.071, 0.31, fur, -0.21)
    tail.rock([-0.196, 0.69, -0.38], [0.073, 0.086, 0.073], cream)
  } else if (kind === 'Fox') {
    tail.rock([-0.24, 0.19, -0.36], [0.248, 0.262, 0.45], fur, 0.61)
    tail.gem([-0.48, 0.416, -0.671], [0.196, 0.298, 0.205], cream, 0.46)
  } else tail.rock([0, 0.13, -0.27], [0.18, 0.18, 0.18], panda ? dark : '#fffaff')
  const brush = tail.mesh()
  brush.position.set(0, 0.41, -0.2)
  const awake = eyes.mesh(true),
    closed = lids.mesh(true)
  const pen = new Model()
  pen.pole([0, 0.193, 0], 0.016, 0.4, '#6d3843', -0.34)
  pen.gem([0.103, 0.457, 0], [0.083, 0.24, 0.034], '#74f6df', -0.42)
  pen.pole([0.098, 0.451, 0.035], 0.012, 0.37, '#ffe494', -0.42)
  const quill = pen.mesh()

  const pot = new Model()
  pot.pole([0, 0, 0], 0.205, 0.306, '#268e96')
  pot.pole([0, 0.154, 0], 0.22, 0.032, '#f0ae3a')
  pot.pole([0, 0.173, 0], 0.19, 0.015, '#175362')
  pot.pole([0, -0.15, 0], 0.21, 0.038, '#195463')
  pot.box([0, 0.097, 0.316], [0.08, 0.08, 0.44], '#369ba0', [-0.42, 0, 0])
  pot.box([0, 0.192, 0.53], [0.211, 0.145, 0.082], '#ffc063', [-0.42, 0, 0])
  for (const side of [-1, 1]) {
    pot.box([side * 0.194, 0.17, -0.08], [0.032, 0.21, 0.038], '#ed973b')
  }
  pot.box([0, 0.275, -0.08], [0.41, 0.038, 0.038], '#facc6b')
  const can = pot.mesh()
  model.add(body.mesh(), awake, closed, brush, quill, can)
  return {
    kind,
    model,
    can,
    animate(time: number, moving: boolean, jump: number, pose: Pose, pour: number) {
      const step = Math.sin(time * (rabbit ? 8 : 12))
      const stride = rabbit ? 0.26 : panda ? 0.065 : 0.105
      const seated = pose === 'meditate' || pose === 'sit' || pose === 'write'
      const breathe = Math.sin(time * 1.23)
      const scribble = Math.sin(time * 8)
      model.position.y = jump + (moving ? Math.abs(step) * stride : (seated ? -0.127 : 0) + 0.019 * breathe)
      model.rotation.z = panda && moving ? step * 0.16 : 0
      model.rotation.x =
        pose === 'write' ? 0.105 + 0.025 * Math.sin(time * 4) : pose === 'water' ? 0.07 * pour : 0
      closed.visible = pose === 'meditate'
      awake.visible = !closed.visible
      brush.rotation.z = Math.sin(time * (cat ? 4.2 : 2.8)) * (cat ? 0.75 : 0.24)
      quill.visible = pose === 'write'
      quill.position.set(0.265 + 0.079 * scribble, 0.49, 0.77 + 0.088 * Math.cos(time * 5))
      quill.rotation.z = 0.11 * scribble
      can.visible = pose === 'water'
      can.position.set(0, 0.4 + 0.15 * pour, 0.816)
      can.rotation.x = 0.84 * pour
      legs.forEach((leg, i) => {
        const side = i < 2 ? -1 : 1
        const front = i % 2 === 1
        const forward = rabbit ? !front : i === 0 || i === 3
        leg.position.set(side * 0.165, 0.32, front ? 0.21 : -0.22)
        leg.rotation.set(moving ? step * (forward ? 0.62 : -0.62) : 0, 0, 0)
        if (front && pose !== 'stand') {
          const reach = pose === 'write' || pose === 'water'
          leg.position.set(side * 0.314, 0.491, reach ? 0.39 : 0.286)
          leg.rotation.x = reach ? -1.74 - 0.5 * pour : -1.06
          leg.rotation.z = reach ? 0 : side * 0.75
          if (pose === 'write' && side === 1) {
            leg.position.x += scribble * 0.066
            leg.position.z += Math.cos(time * 5) * 0.072
          }
        } else if (seated) {
          leg.position.set(side * 0.204, 0.25, 0.08)
          leg.rotation.set(-1.48, side * 0.4, 0)
        }
      })
    },
  }
}

// Keep only the selected animal in the world. Swapping it preserves the
// position and facing of the player, including during a landmark visit.
export function makePlayer(halo: T.Texture, initial: Character) {
  let hero = animal(initial)
  const player = new T.Group()
  player.position.set(-0.22, 0, 2.28)
  player.rotation.y = 0.35
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.53, 1.35),
    new T.MeshBasicMaterial({
      map: halo,
      transparent: true,
      color: '#39203c',
      opacity: 0.84,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.072
  const marker = new Model()
  marker.gem([0, 0, 0], [0.106, 0.2, 0.106], '#fff397')
  const diamond = marker.mesh(true)
  diamond.material.depthTest = false
  diamond.material.transparent = true
  diamond.renderOrder = 1
  player.add(diamond, shadow, hero.model)
  return {
    player,
    select(kind: Character) {
      player.remove(hero.model)
      hero.model.traverse((part) => {
        if (part instanceof T.Mesh) {
          part.geometry.dispose()
          part.material.dispose()
        }
      })
      hero = animal(kind)
      player.add(hero.model)
    },
    hit(ray: T.Raycaster) {
      return ray.intersectObject(hero.model).some((hit) => hit.object.visible)
    },
    spout(target: T.Vector3) {
      return hero.can.localToWorld(target.set(0, 0.192, 0.57))
    },
    update(time: number, moving: boolean, direction: number, jump: number, pose: Pose = 'stand', pour = 0) {
      if (moving) player.rotation.y = direction
      diamond.position.y = (hero.kind === 'Rabbit' ? 2.32 : 2.05) + 0.071 * Math.sin(time * 3) + jump
      diamond.rotation.y = time * 2
      diamond.visible = pose === 'stand'
      hero.animate(time, moving, jump, pose, pour)
    },
  }
}
