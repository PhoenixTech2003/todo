import * as T from 'three'
import { landmarks, nearby, type Place } from './landmarks'
import type { Stage } from './progression'
import type { Sound } from './sound'
import { makePlayer, type Character, type Pose } from './characters'
import { haloTexture, randomSequence } from './forms'
import { studio } from './studio'
import { agora } from './agora'
import { meditation, watering } from './activities'
import { islandTime, type IslandTime } from './time'
import { cabinAngle } from './cabin'
import { paintSky, skies } from './sky'
import { depth, edge, radius, fireX, fireZ, floorHeight, river, terrain, walkable } from './terrain'

// Character position and initial camera angle at each stop.
const viewpoints: Record<Place['path'], [number, number, number]> = {
  '/dashboard': [0, -0.32, 0.46],
  '/today': [0, 3.95, 0],
  '/inbox': [-0.18, 3.82, 0.06],
  '/habits': [3.62, 1.21, -0.32],
  '/calendar': [3.47, -1.48, 0.18],
  '/focus': [-2.53, 1.55, 0.18],
  '/stoic': [-0.39, 0.05, 0.29],
}

export function mountIsland(
  canvas: HTMLCanvasElement,
  sky: HTMLCanvasElement,
  pins: HTMLElement,
  visit: (place: Place) => void,
  play: (sound: Sound) => void,
  character: Character,
  reflect: () => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  const touch = matchMedia('(pointer: coarse)').matches
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.35 : 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  // Refresh shadows on movement and garden changes instead of every ambient frame.
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const scene = new T.Scene()
  const halo = haloTexture()
  const { world, fire, fireGlow, light, progress, grow, flutter, clock, notices } = terrain(halo)
  const avatar = makePlayer(halo, character)
  const { room, windowpane, writing, candle } = studio(halo)
  const court = agora()
  const { seat, breathe } = meditation(fireX, fireZ)
  const { drops, pour } = watering()
  const bed = landmarks.find((p) => p.path === '/habits')!
  let local = islandTime(new Date())
  let pose: Pose = 'stand'
  let visiting = 0,
    arrivedAt = 0,
    wateredAt = -Infinity,
    rangAt = -Infinity,
    entering = false
  room.visible = court.visible = drops.visible = seat.visible = false
  scene.add(world, avatar.player, room, court, seat, drops)
  const sun = new T.DirectionalLight('#ffdb9b', 2.28)
  sun.position.set(6, 9, 4)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(touch ? 768 : 1536)
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.2, far: 28 })
  sun.shadow.normalBias = 0.025
  sun.shadow.bias = -0.0003
  const rim = new T.DirectionalLight('#ff9990', 1.86)
  rim.position.set(-4, 4, -7)
  const fill = new T.HemisphereLight('#ffe7ff', '#b6a4ff', 1.56)
  scene.add(sun, rim, fill)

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
    return { positions, material, size, points }
  }
  const sparks = particles(84, '#fffa80', 0.17)
  const smoke = particles(14, '#ffeade', 0.94, 0.28)
  const burst = particles(38, '#fff06e', 0.32)
  const ripple = new T.Mesh(
    new T.RingGeometry(0.92, 1, 48),
    new T.MeshBasicMaterial({
      color: '#aaffff',
      transparent: true,
      depthWrite: false,
    }),
  )
  ripple.rotation.x = -Math.PI / 2
  ripple.visible = false
  scene.add(ripple)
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
  let paused = false
  const saved = { position: avatar.player.position.clone(), angle: 0, zoom: 1 }
  const water = new T.Plane(new T.Vector3(0, 1, 0), -0.055)
  const splash = new T.Vector3()
  const burstOrigin = new T.Vector3()
  let effect: Sound = 'reward'
  function react(sound: Sound, x: number, y: number, z: number) {
    play(sound)
    if (reduced.matches) return
    effect = sound
    reward = 0
    burstOrigin.set(x, y, z)
    burst.material.color.set(
      sound === 'water'
        ? '#9ef7ff'
        : sound === 'wilt'
          ? '#b77231'
          : sound === '/habits'
            ? '#bcff60'
            : sound === 'pet'
              ? '#ff95bd'
              : '#ffdd65',
    )
    if (sound === 'water') ripple.position.copy(burstOrigin)
  }
  let destination: Place | undefined
  function lighting(time: IslandTime) {
    const { period, daylight } = time
    const inside = room.visible
    sun.position.set(inside ? 5 : period === 'morning' ? -7 : 6, daylight ? 10 : 6, 5)
    sun.color.set(inside ? '#ffcb87' : daylight ? '#fff4d3' : period === 'night' ? '#a2acff' : '#ffbf75')
    sun.intensity = daylight ? 2.42 : 1.94
    rim.color.set(daylight ? '#bde4ff' : '#ff9686')
    rim.intensity = daylight ? 1.15 : 1.78
    fill.intensity = daylight ? 1.85 : 1.48
    windowpane.material.color.set(skies[period][1])
    renderer.shadowMap.needsUpdate = true
    dirty = true
  }

  const markers = landmarks.map((place, i) => {
    const { x, z, height, radius } = place
    return {
      place,
      pin: pins.children[i] as HTMLButtonElement,
      position: new T.Vector3(x, height + 0.48, z),
      bounds: new T.Box3(
        new T.Vector3(x - radius, 0, z - radius),
        new T.Vector3(x + radius, height, z + radius),
      ),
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
    if (room.visible || court.visible || seat.visible) return destination
    if (avatar.hit(ray)) return 'pet'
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
    if (closest) return closest
    if (
      ray.ray.intersectPlane(water, splash) &&
      Math.abs(splash.z) < edge(splash.x) &&
      Math.abs(splash.x - river(splash.z)) < 0.74 &&
      Math.abs(splash.z - 0.45) > 0.5
    )
      return 'water'
  }
  function frameCamera() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    const closeUp = destination
    const w = closeUp ? pins.clientWidth : width
    const panel = closeUp
      ? w - width
      : width > 840 && width === sky.clientWidth
        ? T.MathUtils.clamp(width * 0.28, 314, 354)
        : 0
    const board = closeUp?.path === '/today'
    const fitting = room.visible
      ? [7.25, 6.15]
      : court.visible
        ? [7.67, 7.02]
        : entering
          ? [5.5, 5.9]
          : board
            ? [1.58, 1.24]
            : closeUp?.path === '/focus'
              ? [4.36, 4.48]
              : closeUp?.path === '/habits'
                ? [4.6, 4.62]
                : closeUp?.path === '/calendar'
                  ? [5.22, 6.71]
                  : [5.9, 4.84]
    const ease = 1 - (1 - Math.min(1, visiting / 0.62)) ** 3
    scale =
      (closeUp
        ? Math.min(w / fitting[0], height / fitting[1])
        : Math.min((width - panel) / (radius * 2 + 1.4), height / 14.75)) * zoom
    if (board) scale *= 0.3 + 0.7 * ease
    camera.left = -(width + panel) / (2 * scale)
    camera.right = (width - panel) / (2 * scale)
    camera.top = height / (2 * scale)
    camera.bottom = -camera.top
    const target = room.visible
      ? new T.Vector3(0, 1.16, 0)
      : court.visible
        ? new T.Vector3(0, 1.18, 0)
        : !closeUp
          ? new T.Vector3(0, 0.39, 0)
          : board
            ? new T.Vector3(closeUp.x, 0.978, closeUp.z + 0.11)
            : closeUp.path === '/habits'
              ? new T.Vector3(closeUp.x - 0.43, 0.596, closeUp.z - 0.36)
              : closeUp.path === '/focus'
                ? new T.Vector3(fireX + (local.daylight ? 0 : 0.48), local.daylight ? 1.01 : 0.73, fireZ)
                : new T.Vector3(closeUp.x, closeUp.height * 0.46 + 0.12, closeUp.z)
    camera.position
      .set(
        19 * Math.sin(angle),
        board ? 3.1 : room.visible ? 8.1 : court.visible ? 9.3 : 12,
        19 * Math.cos(angle),
      )
      .add(target)
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    if (board) {
      // Fit the HTML checklist to the projection of the board's wooden face.
      const centre = new T.Vector3(closeUp.x, 0.92, closeUp.z + 0.11).project(camera)
      const el = pins.parentElement!
      el.style.setProperty('--board-x', ((1 + centre.x) * width) / 2 + 'px')
      el.style.setProperty('--board-y', ((1 - centre.y) * height) / 2 + 'px')
      el.style.setProperty('--board-w', 1.101 * scale + 'px')
      el.style.setProperty('--board-h', 0.622 * scale + 'px')
    }
    if (!closeUp)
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
      paintSky(sky, sky.clientWidth, sky.clientHeight, local)
      frameCamera()
    }
  })
  resize.observe(canvas)
  resize.observe(sky)
  resize.observe(pins)
  function changeZoom(factor: number) {
    if (destination?.path === '/today') return
    zoom = T.MathUtils.clamp(zoom * factor, 0.66, 1.58)
    frameCamera()
  }

  let wateringTimer: number | undefined
  function waterGarden() {
    wateredAt = performance.now()
    dirty = true
    window.clearTimeout(wateringTimer)
    wateringTimer = window.setTimeout(() => {
      wateredAt = -Infinity
      dirty = true
    }, 2000)
  }

  function interact() {
    if (destination) {
      const { path, x, z, height, radius } = destination
      if (entering) return
      if (path === '/dashboard') return react('write', 0.26, 1, 0.57)
      if (path === '/stoic') {
        reflect()
        return react(path, 0.68, 1, 0.61)
      }
      if (path === '/calendar') rangAt = performance.now()
      if (path === '/habits') waterGarden()
      react(path === '/focus' && local.daylight ? 'meditate' : path, x, height * 0.76, z + radius * 0.48)
    } else react('pet', pos.x, pos.y + 1.45, pos.z)
  }
  const controller = new AbortController()
  const { signal } = controller
  canvas.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        if (!event.repeat) interact()
      }
    },
    { signal },
  )
  const keys = new Set<string>()
  let walkingTo: T.Vector3 | undefined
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
        !!document.querySelector('[role=dialog]') ||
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
      walkingTo = undefined
      keys.add(key)
    },
    { signal },
  )
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()), { signal })
  window.addEventListener('blur', () => keys.clear(), { signal })
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || entering || destination?.path === '/today') return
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
        canvas.title = hovered === 'pet' ? 'Pet ' + character : ''
        for (const { pin, place } of markers) pin.toggleAttribute('data-hover', place === hovered)
        return
      }
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return
      drag.moved = true
      canvas.style.cursor = ''
      angle = drag.angle - (event.clientX - drag.x) * 0.008
      if (room.visible) angle = T.MathUtils.clamp(angle, -0.29, 1.13)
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
      walkingTo = undefined
      if (!place) {
        // Follow a tap on open ground until reaching the point or an obstacle.
        if (!destination && ray.ray.intersectPlane(water, hit) && walkable(hit.x, hit.z))
          walkingTo = hit.clone()
        return
      }
      if (place === 'water') react('water', splash.x, splash.y, splash.z)
      else if (place === 'pet') react('pet', pos.x, pos.y + 1.45, pos.z)
      else if (place === destination) interact()
      else visit(place)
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

  let nextStep = 0
  let last = 0,
    elapsed = 0,
    reward = 9
  const pos = avatar.player.position
  function animate(now: number) {
    if (paused || document.hidden || (now - last < (keys.size || drag ? 13 : 32) && !dirty)) return
    if (reduced.matches && !dirty && !keys.size && !walkingTo) return
    if (reduced.matches && entering) enterCabin()
    const delta = Math.max(0, (now - last) / 1000)
    // Limit movement steps for collision detection. Landmark animations use
    // elapsed time so the walk and zoom finish on slower devices too.
    const dt = Math.min(delta, 0.066)
    last = now
    const before = visiting
    visiting = reduced.matches ? 4 : Math.max(0, (now - arrivedAt) / 1000)
    if (destination?.path === '/today' && before < 0.62) frameCamera()
    const arriving = destination?.path === '/focus' && visiting < 0.73
    if (entering) {
      const f = Math.min(1, visiting / 0.85)
      const distance = 3.16 - f * 1.71
      pos.set(
        destination!.x + Math.sin(cabinAngle) * distance,
        0.32 * f,
        destination!.z + Math.cos(cabinAngle) * distance,
      )
      avatar.player.rotation.y = cabinAngle + Math.PI
      if (f === 1) enterCabin()
    } else if (destination?.path === '/focus' && before < 0.73) {
      const f = Math.min(1, visiting / 0.73)
      pos.x = fireX + (local.daylight ? 0 : 1.21) + (1 - f) * 1.19
      pos.y = local.daylight ? 0.64 * f : 0
      avatar.player.rotation.y = arriving ? -1.57 : local.daylight ? 0.12 : -0.93
    }
    const pressed = (key: string, arrow: string) => Number(keys.has(key) || keys.has(arrow))
    const x = pressed('d', 'arrowright') - pressed('a', 'arrowleft')
    const z = pressed('s', 'arrowdown') - pressed('w', 'arrowup')
    const dx = walkingTo ? walkingTo.x - pos.x : 0
    const dz = walkingTo ? walkingTo.z - pos.z : 0
    const distance = Math.hypot(dx, dz)
    if (distance < 0.03) walkingTo = undefined
    const moving = !!(x || z || walkingTo)
    const heading = walkingTo ? Math.atan2(dx, dz) : angle + Math.atan2(x, z)
    if (moving) {
      if (now >= nextStep) {
        nextStep = now + 260
        play('step')
      }
      const step = Math.min(dt * 3.2, walkingTo ? distance : Infinity)
      const nextX = pos.x + Math.sin(heading) * step
      const nextZ = pos.z + Math.cos(heading) * step
      if (walkingTo && !walkable(nextX, nextZ)) walkingTo = undefined
      if (walkable(nextX, pos.z)) pos.x = nextX
      if (walkable(pos.x, nextZ)) pos.z = nextZ
      pos.y = floorHeight(pos.x, pos.z)
      const next = nearby(pos.x, pos.z)
      for (const { pin, place } of markers) pin.toggleAttribute('data-near', next === place)
    }
    if (!reduced.matches) elapsed += dt
    const t = elapsed
    reward += delta
    const bounce = Math.max(0, 1 - ((reward - 0.28) / 0.28) ** 2)
    const waterAge = reduced.matches && Number.isFinite(wateredAt) ? 1 : Math.max(0, (now - wateredAt) / 1000)
    const bellAge = Math.max(0, (now - rangAt) / 1000)
    const wateringNow = pose === 'water' && waterAge < 2
    const tilt = wateringNow ? Math.min(1, waterAge * 4, (2 - waterAge) * 3) : 0
    const walking = entering || arriving
    avatar.update(
      t,
      moving || walking,
      walking ? avatar.player.rotation.y : heading,
      (effect === 'pet' || effect === 'reward') && pose === 'stand' ? bounce * 0.62 : 0,
      walking ? 'stand' : pose,
      tilt,
    )
    if (room.visible) {
      candle.intensity = 2.56 + Math.sin(t * 12) * 0.21
      writing.scale.x = reduced.matches ? 1 : 0.1 + 0.9 * ((t * 0.19) % 1)
    }
    if (seat.visible) breathe(t, effect === 'meditate' ? bounce : 0)
    if (pose === 'water') pour(waterAge, avatar.spout, bed.x, bed.z)
    clock.tick(t, reduced.matches ? 0 : Math.min(1, bellAge / 2.65))
    ripple.visible = effect === 'water' && reward < 1
    if (ripple.visible) {
      ripple.scale.setScalar(0.06 + reward * 0.63)
      ripple.material.opacity = 1 - reward
    }
    flutter(t, wateringNow ? Math.sin((waterAge * Math.PI) / 2) : 0, reduced.matches ? 1 : delta)
    const flare = effect === '/focus' ? bounce : 0
    light.intensity = 5.8 + Math.cos(t * 13) + 8 * flare
    fire.scale.y = 0.91 + 0.14 * Math.sin(t * 11) + flare * 0.93
    dust.forEach(([a, b, c], i) => {
      if (i < 15) {
        const age = (i / 15 + t * 0.59) % 1
        sparks.positions.setXYZ(i, fireX + Math.sin(a + t) * age * 0.51, 0.54 + age * 1.67, fireZ + c * 0.05)
      } else sparks.positions.setXYZ(i, a + 0.38 * Math.sin(t + b), b + 0.21 * Math.sin(t * 0.8 + i), c)
    })
    for (let i = 0; i < smoke.positions.count; i++) {
      const age = (i / smoke.positions.count + t * 0.284) % 1
      smoke.positions.setXYZ(
        i,
        -2.83 - age * age * 1.2 + 0.1 * Math.sin(8 * age + t),
        4.14 + age * 1.35,
        -2.12,
      )
    }
    for (let i = 0; i < foam.positions.count; i++) {
      const f = (i * 0.618 + t * 0.55) % 1
      const fx = river(depth - 0.4) + dust[i][0] * 0.122
      foam.positions.setXYZ(i, fx, 0.09 - 5.33 * f ** 2, edge(fx) + 0.12 + f * 0.56)
    }
    burst.material.visible = reward < 1
    if (reward < 1) {
      burst.material.opacity = 1 - reward ** 2
      for (let i = 0; i < burst.positions.count; i++) {
        burst.positions.setXYZ(
          i,
          burstOrigin.x + dust[i][0] * reward * 0.31,
          burstOrigin.y + (effect === 'water' ? 0.25 : 0.72) * ((dust[i][1] + 2) * reward - 5 * reward ** 2),
          burstOrigin.z + dust[i][2] * reward * 0.38,
        )
      }
    }
    for (const p of [sparks, smoke, foam, burst]) {
      p.material.size = p.size * scale
      p.positions.needsUpdate = true
    }
    if (moving || walking || wateringNow || reward < 1 || bellAge < 2.65)
      renderer.shadowMap.needsUpdate = true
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
  let stages: Stage[] = []
  let lastFraction = -1
  function resetVisit(place: Place) {
    angle = entering ? cabinAngle : viewpoints[place.path][2]
    zoom = 1
  }
  function showLocation() {
    room.visible = destination?.path === '/dashboard' && !entering
    court.visible = destination?.path === '/stoic'
    world.visible = !(room.visible || court.visible)
    seat.visible = destination?.path === '/focus' && local.daylight
    avatar.player.visible = notices.visible = destination?.path !== '/today'
    fire.visible = light.visible = fireGlow.visible = !seat.visible
    sparks.points.visible = world.visible && !seat.visible
    smoke.points.visible = foam.points.visible = world.visible
    drops.visible = false
    lighting(local)
    frameCamera()
  }
  function enterCabin() {
    entering = false
    angle = viewpoints['/dashboard'][2]
    pos.set(0, 0.54, -0.32)
    avatar.player.rotation.y = 0
    pose = 'write'
    showLocation()
  }
  function placePlayer(place: Place) {
    const [x, z] = viewpoints[place.path]
    pos.set(x, floorHeight(x, z), z)
    avatar.player.rotation.y = angle + (x < place.x ? 0.54 : -0.54)
    if (place.path === '/stoic') {
      pos.y = 0.049
      avatar.player.rotation.y = 0.74
    }
    if (place.path === '/habits') {
      pose = 'water'
      avatar.player.rotation.y = 0.883
    }
    if (place.path === '/focus') {
      pose = local.daylight ? 'meditate' : 'sit'
      pos.set(
        fireX + (local.daylight ? 0 : 1.21),
        local.daylight ? 0.64 : 0,
        fireZ + (local.daylight ? 0 : -0.28),
      )
      avatar.player.rotation.y = local.daylight ? 0.12 : -0.93
    }
  }
  return {
    setTime(time: IslandTime) {
      const changed = local.period !== time.period
      local = time
      clock.set(time)
      if (changed || !sky.width || !sky.dataset.period) {
        sky.dataset.period = time.period
        paintSky(sky, sky.clientWidth, sky.clientHeight, local)
        if (changed && destination?.path === '/focus') placePlayer(destination)
        showLocation()
      }
      dirty = true
    },
    select(next: Character) {
      if (character === next) return
      character = next
      canvas.title = ''
      avatar.select(next)
      react('pet', pos.x, pos.y + 1.45, pos.z)
      renderer.shadowMap.needsUpdate = true
      dirty = true
    },
    zoom: changeZoom,
    interact,
    pause(value: boolean) {
      paused = value
      dirty = true
    },
    setDestination(place?: Place) {
      keys.clear()
      walkingTo = undefined
      drag = undefined
      reward = 9
      pose = 'stand'
      visiting = reduced.matches ? 4 : 0
      entering = place?.path === '/dashboard' && !reduced.matches
      arrivedAt = performance.now()
      wateredAt = rangAt = -Infinity
      if (place) {
        if (!destination) {
          saved.position.copy(pos)
          saved.angle = angle
          saved.zoom = zoom
        }
        resetVisit(place)
        placePlayer(place)
        for (const { pin } of markers) pin.removeAttribute('data-hover')
      } else if (destination) {
        pos.copy(saved.position)
        angle = saved.angle
        zoom = saved.zoom
        avatar.player.rotation.y = angle + 0.35
      }
      destination = place
      if (place?.path === '/dashboard' && !entering) enterCabin()
      else showLocation()
      // Draw the new place now, so the old one never shows for a frame.
      renderer.shadowMap.needsUpdate = true
      dirty = true
      animate(performance.now())
    },
    setProgress(fraction: number, next: Stage[]) {
      if (lastFraction === fraction && stages.length === next.length && next.every((s, i) => s === stages[i]))
        return
      lastFraction = fraction
      progress(fraction)
      if (stages.length === next.length && destination?.path === '/habits') {
        const changed = next.find((stage, i) => stage !== stages[i])
        if (changed === 'bloom' || changed === 'green') waterGarden()
        if (changed)
          react(
            changed === 'wilt' || changed === 'rot' ? 'wilt' : '/habits',
            destination.x,
            0.61,
            destination.z,
          )
      }
      stages = next
      grow(stages)
      renderer.shadowMap.needsUpdate = true
      dirty = true
    },
    reset() {
      angle = 0
      zoom = 1
      if (destination) resetVisit(destination)
      frameCamera()
    },
    celebrate() {
      if (!reduced.matches) {
        effect = 'reward'
        reward = 0
        burstOrigin.set(pos.x, pos.y + 1.1, pos.z)
        burst.material.color.set('#fff06e')
      }
    },
    dispose() {
      renderer.setAnimationLoop(null)
      window.clearTimeout(wateringTimer)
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
