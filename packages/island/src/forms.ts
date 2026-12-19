import * as T from 'three'

export type Point = [number, number, number]

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const cube = new T.BoxGeometry()
const stone = new T.DodecahedronGeometry(1)
const gem = new T.IcosahedronGeometry(1)
const cylinder = new T.CylinderGeometry(1, 1, 1, 9)
const cone = new T.ConeGeometry(1, 1, 8)

// Bake the many little painted pieces of a model into a single draw call.
export class Model {
  private positions: number[] = []
  private colors: number[] = []
  private vertex = new T.Vector3()
  private ink = new T.Color()

  private paint(color: string, count: number) {
    const { r, g, b } = this.ink.set(color)
    for (let i = 0; i < count; i++) this.colors.push(r, g, b)
  }

  triangle(a: Point, b: Point, c: Point, color: string) {
    this.positions.push(...a, ...b, ...c)
    this.paint(color, 3)
  }

  private add(shape: T.BufferGeometry, at: Point, size: Point, color: string, rotation: Point) {
    const transform = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation, 'YXZ'))
    transform.scale(new T.Vector3(...size))
    transform.setPosition(...at)
    const vertices = shape.getAttribute('position')
    const count = shape.index?.count ?? vertices.count
    for (let i = 0; i < count; i++) {
      const { x, y, z } = this.vertex
        .fromBufferAttribute(vertices, shape.index?.getX(i) ?? i)
        .applyMatrix4(transform)
      this.positions.push(x, y, z)
    }
    this.paint(color, count)
  }

  box(at: Point, size: Point, color: string, rotation: Point = [0, 0, 0]) {
    this.add(cube, at, size, color, rotation)
  }
  rock(at: Point, size: Point, color: string, angle = 0) {
    this.add(stone, at, size, color, [0, angle, 0])
  }
  gem(at: Point, size: Point, color: string, angle = 0) {
    this.add(gem, at, size, color, [0, 0, angle])
  }
  pole(at: Point, radius: number, height: number, color: string, tilt = 0) {
    this.add(cylinder, at, [radius, height, radius], color, [0, 0, tilt])
  }
  cone(at: Point, radius: number, height: number, color: string) {
    this.add(cone, at, [radius, height, radius], color, [0, 0, 0])
  }

  mesh(unlit = false) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geometry.computeVertexNormals()
    const settings = { vertexColors: true, side: T.DoubleSide }
    const mesh = new T.Mesh(
      geometry,
      unlit ? new T.MeshBasicMaterial(settings) : new T.MeshLambertMaterial(settings),
    )
    mesh.castShadow = mesh.receiveShadow = !unlit
    return mesh
  }
}

export function haloTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [n, opacity] of [
    [0, 1],
    [0.22, 0.55],
    [0.5, 0.18],
    [1, 0],
  ]) {
    gradient.addColorStop(n, `rgba(255,255,255,${opacity})`)
  }
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}

export function glow(
  parent: T.Object3D,
  map: T.Texture,
  at: Point,
  size: number,
  color: string,
  opacity: number,
) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map,
      color,
      opacity,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  )
  sprite.scale.setScalar(size)
  sprite.position.set(...at)
  parent.add(sprite)
  return sprite
}
