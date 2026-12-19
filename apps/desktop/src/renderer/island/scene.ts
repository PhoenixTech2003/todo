import * as T from 'three'
import { landmarks, nearby, type Place } from './landmarks'
import { makeFox } from './fox'
import { haloTexture, randomSequence } from './forms'
import { paintSky } from './sky'
import { fireX, fireZ, floorHeight, terrain, walkable } from './terrain'

export function mountIsland(
  canvas: HTMLCanvasElement,
  sky: HTMLCanvasElement,
  pins: HTMLElement,
  visit: (place: Place) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  // Only the fox moves across the sun's shadow map.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const scene = new T.Scene()
  const halo = haloTexture()
  const { world, fire, light, progress, grow } = terrain(halo)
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
  let destination: Place | undefined
  const markers = landmarks.map((place, i) => {
    const { x, z, height, radius } = place
    return {
      place,
      pin: pins.children[i] as HTMLButtonElement,
      position: new T.Vector3(x, height + 0.48, z),
      bounds: new T.Box3(new T.Vector3(x - radius, 0, z - radius), new T.Vector3(x + radius, height, z + radius)),
    }
  })
  const ray = new T.Raycaster()
  const hit = new T.Vector3()
  function target(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    const pointer = new T.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2,
    )
    ray.setFromCamera(pointer, camera)
    let closest: Place | undefined
    let distance = Infinity
    for (const { place, bounds } of markers) {
      if (!ray.ray.intersectBox(bounds, hit)) continue
      const d = hit.distanceTo(ray.ray.origin)
      if (d < distance) {
        distance = d
        closest = place
      }
    }
    return closest
  }
  function frameCamera() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    // A wide window leaves the left quarter of the sky for the place being visited.
    const closeUp = width >= 1260 ? destination : undefined
    const panel = closeUp ? -0.76 * width : width > 840 ? T.MathUtils.clamp(width * 0.28, 314, 354) : 0
    scale = closeUp
      ? Math.min(height / 7.8, (width * 0.104) / Math.max(1.13, closeUp.radius * 1.3))
      : Math.min((width - panel) / 14.65, height / 13.95) * zoom
    const size = height / scale
    camera.left = -(width + panel) / (2 * scale)
    camera.right = (width - panel) / (2 * scale)
    camera.top = size / 2
    camera.bottom = -size / 2
    const target = closeUp
      ? new T.Vector3(closeUp.x, closeUp.height * 0.51, closeUp.z)
      : new T.Vector3(0, 0.39, 0)
    const turn = closeUp ? closeUp.x * 0.054 : angle
    camera.position.set(19 * Math.sin(turn), 12, 19 * Math.cos(turn)).add(target)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const { pin, position } of markers) {
      const point = position.clone().project(camera)
      pin.style.left = (point.x + 1) * 50 + '%'
      pin.style.top = (1 - point.y) * 50 + '%'
      pin.style.zIndex = String(Math.round((1 - point.z) * 100))
    }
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
  let drag: { x: number; y: number; moved: boolean; angle: number } | undefined
  const controls = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']
  window.addEventListener(
    'keydown',
    (event) => {
      const key = event.key.toLowerCase()
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        !!destination ||
        (!controls.includes(key) && key !== 'e') ||
        (event.target instanceof HTMLElement &&
          event.target.closest('input, textarea, [contenteditable], [role=dialog]'))
      )
        return
      if (key === 'e') {
        const place = nearby(pos.x, pos.z)
        if (!event.repeat && place) visit(place)
        return
      }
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
      if (event.button !== 0) return
      canvas.focus()
      drag = { x: event.clientX, y: event.clientY, moved: false, angle }
      canvas.setPointerCapture(event.pointerId)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (event) => {
      if (!drag) {
        const hovered = target(event)
        canvas.style.cursor = hovered ? 'pointer' : ''
        for (const { pin, place } of markers) pin.toggleAttribute('data-hover', place === hovered)
        return
      }
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return
      drag.moved = true
      canvas.style.cursor = ''
      angle = drag.angle - (event.clientX - drag.x) * 0.008
      frameCamera()
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerleave',
    () => {
      for (const { pin } of markers) pin.removeAttribute('data-hover')
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerup',
    (event) => {
      if (!drag || drag.moved) return
      const place = target(event)
      if (place) visit(place)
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
    if ((destination || reduced.matches) && !dirty && !keys.size) return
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
      const next = nearby(pos.x, pos.z)
      for (const { pin, place } of markers) pin.toggleAttribute('data-near', next === place)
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
    setDestination(place?: Place) {
      keys.clear()
      destination = place
      if (place) {
        reward = 9
        drag = undefined
        for (const { pin } of markers) pin.removeAttribute('data-hover')
      }
      frameCamera()
    },
    setProgress(fraction: number, checkIns: number) {
      progress(fraction)
      grow(checkIns)
      renderer.shadowMap.needsUpdate = true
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
