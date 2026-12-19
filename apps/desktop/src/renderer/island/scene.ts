import * as T from 'three'
import { makeFox } from './fox'
import { haloTexture, randomSequence } from './forms'
import { paintSky } from './sky'
import { fireX, fireZ, floorHeight, terrain, walkable } from './terrain'

export function mountIsland(canvas: HTMLCanvasElement, sky: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  // Only the fox moves across the sun's shadow map.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const scene = new T.Scene()
  const halo = haloTexture()
  const { world, fire, light, progress } = terrain(halo)
  const fox = makeFox(halo)
  scene.add(world, fox.player)
  const sun = new T.DirectionalLight('#ffdb9b', 2.28)
  sun.position.set(6, 9, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.2, far: 28 })
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.0003
  const rim = new T.DirectionalLight('#ff9990', 1.86)
  rim.position.set(-4, 4, -7)
  scene.add(sun, rim, new T.HemisphereLight('#ffe7ff', '#b6a4ff', 1.56))

  const rand = randomSequence(557)
  function particles(count: number, color: string, size: number, opacity = 1) {
    const geometry = new T.BufferGeometry()
    const positions = new T.BufferAttribute(new Float32Array(count * 3), 3)
    geometry.setAttribute('position', positions)
    const material = new T.PointsMaterial({
      color,
      map: halo,
      size,
      transparent: true,
      opacity,
      depthWrite: false,
    })
    const points = new T.Points(geometry, material)
    points.frustumCulled = false
    scene.add(points)
    return { positions, material, size }
  }
  const sparks = particles(84, '#fffa80', 0.17)
  const smoke = particles(14, '#ffeade', 0.94, 0.28)
  const burst = particles(38, '#fff06e', 0.32)
  const foam = particles(58, '#dcffff', 0.31, 0.72)
  const dust = Array.from({ length: sparks.positions.count }, () => [
    rand() * 13 - 6.5,
    rand() * 3.8,
    rand() * 10 - 5,
  ])
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 90)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let angle = 0,
    zoom = 1,
    scale = 1
  let dirty = true
  function frameCamera() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    const panel = width > 840 ? T.MathUtils.clamp(width * 0.28, 314, 354) : 0
    scale = Math.min((width - panel) / 14.65, height / 13.95) * zoom
    const size = height / scale
    camera.left = -(width + panel) / (2 * scale)
    camera.right = (width - panel) / (2 * scale)
    camera.top = size / 2
    camera.bottom = -size / 2
    camera.position.set(19 * Math.sin(angle), 12.4, 19 * Math.cos(angle))
    camera.lookAt(0, 0.39, 0)
    camera.updateProjectionMatrix()
    dirty = true
  }
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w && h) {
      renderer.setSize(w, h, false)
      paintSky(sky, w, h)
      frameCamera()
    }
  })
  resize.observe(canvas)
  function changeZoom(factor: number) {
    zoom = T.MathUtils.clamp(zoom * factor, 0.66, 1.58)
    frameCamera()
  }

  const controller = new AbortController()
  const { signal } = controller
  const keys = new Set<string>()
  let drag: { x: number; angle: number } | undefined
  const controls = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']
  window.addEventListener(
    'keydown',
    (event) => {
      const key = event.key.toLowerCase()
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        !controls.includes(key) ||
        (event.target instanceof HTMLElement &&
          event.target.closest('input, textarea, [contenteditable], [role=dialog]'))
      )
        return
      event.preventDefault()
      keys.add(key)
    },
    { signal },
  )
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()), { signal })
  window.addEventListener('blur', () => keys.clear(), { signal })
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      canvas.focus()
      drag = { x: event.clientX, angle }
      canvas.setPointerCapture(event.pointerId)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (event) => {
      if (!drag) return
      angle = drag.angle - (event.clientX - drag.x) * 0.008
      frameCamera()
    },
    { signal },
  )
  canvas.addEventListener(
    'lostpointercapture',
    () => {
      drag = undefined
    },
    { signal },
  )
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      changeZoom(Math.exp(-event.deltaY * 0.0012))
    },
    { signal, passive: false },
  )

  let last = 0,
    elapsed = 0,
    reward = 9
  const pos = fox.player.position
  function animate(now: number) {
    if (document.hidden || (now - last < (keys.size || drag ? 13 : 32) && !dirty)) return
    if (reduced.matches && !dirty && !keys.size) return
    const dt = Math.min((now - last) / 1000, 0.066)
    last = now
    const pressed = (key: string, arrow: string) => Number(keys.has(key) || keys.has(arrow))
    const x = pressed('d', 'arrowright') - pressed('a', 'arrowleft')
    const z = pressed('s', 'arrowdown') - pressed('w', 'arrowup')
    const moving = !!(x || z)
    const heading = angle + Math.atan2(x, z)
    if (moving) {
      const nextX = pos.x + Math.sin(heading) * dt * 3.2
      const nextZ = pos.z + Math.cos(heading) * dt * 3.2
      if (walkable(nextX, pos.z)) pos.x = nextX
      if (walkable(pos.x, nextZ)) pos.z = nextZ
      pos.y = floorHeight(pos.x, pos.z)
    }
    if (!reduced.matches) elapsed += dt
    const t = elapsed
    reward += dt
    const bounce = Math.max(0, 1 - ((reward - 0.28) / 0.28) ** 2)
    fox.update(t, moving, heading, bounce * 0.62)
    light.intensity = 5.8 + Math.cos(t * 13)
    fire.scale.y = 0.91 + 0.14 * Math.sin(t * 11)
    dust.forEach(([a, b, c], i) => {
      if (i < 15) {
        const age = (i / 15 + t * 0.59) % 1
        sparks.positions.setXYZ(i, fireX + Math.sin(a + t) * age * 0.51, 0.54 + age * 1.67, fireZ + c * 0.05)
      } else sparks.positions.setXYZ(i, a + 0.38 * Math.sin(t + b), b + 0.21 * Math.sin(t * 0.8 + i), c)
    })
    for (let i = 0; i < smoke.positions.count; i++) {
      const age = (i / smoke.positions.count + t * 0.284) % 1
      smoke.positions.setXYZ(i, -2.66 - age * age * 1.2 + 0.1 * Math.sin(8 * age + t), 4.14 + age * 1.35, -1.73)
    }
    for (let i = 0; i < foam.positions.count; i++) {
      const f = (i * 0.618 + t * 0.55) % 1
      const fx = 2.24 + dust[i][0] * 0.122
      foam.positions.setXYZ(i, fx, 0.09 - 5.33 * f ** 2, 4.85 * Math.sqrt(1 - (fx / 6.35) ** 2) + 0.12 + f * 0.56)
    }
    burst.material.visible = reward < 1
    if (reward < 1) {
      burst.material.opacity = 1 - reward ** 2
      for (let i = 0; i < burst.positions.count; i++) {
        burst.positions.setXYZ(
          i,
          pos.x + dust[i][0] * reward * 0.38,
          pos.y + 1 + (dust[i][1] + 3) * reward - 5 * reward ** 2,
          pos.z + dust[i][2] * reward * 0.45,
        )
      }
    }
    for (const p of [sparks, smoke, foam, burst]) {
      p.material.size = p.size * scale
      p.positions.needsUpdate = true
    }
    if (moving || reward < 1) renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    dirty = false
  }
  reduced.addEventListener(
    'change',
    () => {
      reward = 9
      dirty = true
    },
    { signal },
  )
  renderer.setAnimationLoop(animate)
  return {
    zoom: changeZoom,
    setProgress(fraction: number) {
      progress(fraction)
      dirty = true
    },
    reset() {
      angle = 0
      zoom = 1
      frameCamera()
    },
    celebrate() {
      if (!reduced.matches) reward = 0
    },
    dispose() {
      renderer.setAnimationLoop(null)
      controller.abort()
      resize.disconnect()
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Sprite) {
          obj.geometry.dispose()
          obj.material.dispose()
        }
      })
      halo.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
