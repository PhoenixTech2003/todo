import * as T from 'three'
import { Model } from './forms'

export function makeFox(halo: T.Texture) {
  const player = new T.Group(),
    fox = new T.Group()
  const orange = '#ff7124',
    cream = '#fff2d0',
    black = '#291d32'
  const body = new Model(),
    tail = new Model(),
    eyes = new Model()
  body.rock([0, 0.46, 0], [0.34, 0.33, 0.45], orange)
  body.rock([0, 0.48, 0.31], [0.27, 0.29, 0.22], cream)
  body.rock([0, 0.7, 0.21], [0.41, 0.125, 0.38], '#1dc7b3')
  body.rock([0, 1, 0.24], [0.535, 0.45, 0.45], orange)
  const legs: T.Object3D[] = []
  for (const s of [-1, 1]) {
    body.gem([s * 0.338, 1.321, 0.19], [0.208, 0.34, 0.156], orange, s * -0.26)
    body.gem([s * 0.35, 1.37, 0.283], [0.125, 0.196, 0.099], '#643444', s * -0.26)
    body.rock([s * 0.266, 0.889, 0.461], [0.285, 0.164, 0.182], cream)
    eyes.rock([s * 0.228, 1.035, 0.626], [0.055, 0.078, 0.052], black)
    eyes.rock([s * 0.22, 1.06, 0.669], [0.016, 0.019, 0.016], '#ffffff')
    for (const z of [-0.22, 0.21]) {
      const leg = new Model()
      leg.pole([0, -0.106, 0], 0.096, 0.242, '#ac4833')
      leg.rock([0, -0.231, 0.016], [0.111, 0.119, 0.138], black)
      const foot = leg.mesh()
      foot.position.set(s * 0.165, 0.32, z)
      fox.add(foot)
      legs.push(foot)
    }
  }
  body.rock([0, 0.893, 0.61], [0.205, 0.15, 0.16], cream)
  eyes.rock([0, 0.951, 0.755], [0.086, 0.064, 0.061], black)
  tail.rock([-0.24, 0.19, -0.36], [0.248, 0.262, 0.45], orange, 0.61)
  tail.gem([-0.48, 0.416, -0.671], [0.196, 0.298, 0.205], cream, 0.46)
  const brush = tail.mesh()
  brush.position.set(0, 0.41, -0.2)
  fox.add(body.mesh(), eyes.mesh(true), brush)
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
  // The marker keeps the player locatable behind the cabin and tall trees.
  diamond.material.depthTest = false
  diamond.material.transparent = true
  diamond.renderOrder = 1
  player.add(shadow, fox, diamond)
  player.position.set(-0.22, 0, 2.28)
  fox.rotation.y = 0.35
  return {
    player,
    face(angle: number) {
      fox.rotation.y = angle
    },
    update(time: number, moving: boolean, direction: number, jump: number) {
      if (moving) fox.rotation.y = direction
      diamond.position.y = 2.05 + 0.071 * Math.sin(time * 3) + jump
      diamond.rotation.y = time * 2
      fox.position.y = jump + (moving ? Math.abs(Math.sin(time * 12)) * 0.105 : 0.02 * Math.sin(time * 2.7))
      brush.rotation.z = Math.sin(time * 2.8) * 0.24
      legs.forEach((leg, i) => {
        leg.rotation.x = moving ? Math.sin(time * 12) * (i === 0 || i === 3 ? 0.62 : -0.62) : 0
      })
    },
  }
}
