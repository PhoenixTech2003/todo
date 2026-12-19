import * as T from 'three'
import { Model } from './forms'
import { floorHeight } from './terrain'

export const characters = ['Fox', 'Rabbit', 'Panda', 'Black cat'] as const
export type Character = (typeof characters)[number]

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
    eyes = new Model()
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
  eyes.rock([0, 0.951, 0.755], [0.086, 0.064, 0.061], rabbit || cat ? '#fa8096' : dark)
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
  model.add(body.mesh(), eyes.mesh(true), brush)
  return {
    kind,
    model,
    animate(time: number, moving: boolean, jump: number) {
      const step = Math.sin(time * (rabbit ? 8 : 12))
      const stride = rabbit ? 0.26 : panda ? 0.065 : 0.105
      model.position.y = jump + (moving ? Math.abs(step) * stride : 0.02 * Math.sin(time * 2.7))
      model.rotation.z = panda && moving ? step * 0.16 : 0
      brush.rotation.z = Math.sin(time * (cat ? 4.2 : 2.8)) * (cat ? 0.75 : 0.24)
      legs.forEach((leg, i) => {
        const forward = rabbit ? i % 2 === 0 : i === 0 || i === 3
        leg.rotation.x = moving ? step * (forward ? 0.62 : -0.62) : 0
      })
    },
  }
}

// Swap the models between fixed spots. The player's position, facing, camera
// and destination stay put, even when changing characters during a visit.
export function makeCast(halo: T.Texture, initial: Character) {
  const cast = characters.map(animal)
  const group = new T.Group()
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
  function spot(x: number, z: number, angle: number, size: number) {
    const root = new T.Group()
    root.position.set(x, floorHeight(x, z), z)
    root.rotation.y = angle
    root.scale.setScalar(size)
    root.add(shadow.clone())
    group.add(root)
    return root
  }
  const player = spot(-0.22, 2.28, 0.35, 1)
  const friends = [
    spot(-4.16, 0.78, 0.59, 0.76),
    spot(2.18, 0.42, -0.42, 0.76),
    spot(3.63, -0.46, -0.36, 0.76),
  ]
  const restingAngles = friends.map((root) => root.rotation.y)
  const marker = new Model()
  marker.gem([0, 0, 0], [0.106, 0.2, 0.106], '#fff397')
  const diamond = marker.mesh(true)
  diamond.material.depthTest = false
  diamond.material.transparent = true
  diamond.renderOrder = 1
  player.add(diamond)
  function select(kind: Character) {
    const index = cast.findIndex((a) => a.kind === kind)
    const next = cast[index]
    cast[index] = cast[0]
    cast[0] = next
    player.add(next.model)
    friends.forEach((root, i) => root.add(cast[i + 1].model))
  }
  select(initial)
  return {
    group,
    player,
    select,
    hit(ray: T.Raycaster) {
      const models = cast.filter((a) => a.model.parent?.visible).map((a) => a.model)
      const hit = ray.intersectObjects(models)[0]
      if (!hit) return
      return cast.find((a) => a.model === hit.object.parent)?.kind
    },
    update(time: number, moving: boolean, direction: number, jump: number, visiting: boolean) {
      if (moving) player.rotation.y = direction
      const hero = cast[0]
      diamond.position.y = (hero.kind === 'Rabbit' ? 2.32 : 2.05) + 0.071 * Math.sin(time * 3) + jump
      diamond.rotation.y = time * 2
      hero.animate(time, moving, jump)
      friends.forEach((root, i) => {
        const distance = root.position.distanceTo(player.position)
        root.visible = !visiting && distance > 0.86
        if (!root.visible) return
        if (distance < 1.5) root.lookAt(player.position.x, root.position.y, player.position.z)
        else root.rotation.set(0, restingAngles[i], 0)
        cast[i + 1].animate(time + i * 1.7, false, 0)
      })
    },
  }
}
