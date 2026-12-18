import * as T from 'three'
import { integrateRotation } from './crash.js'
import { floorAt, surfaceNormal } from './damage.js'
import { clamp } from './math.js'
import { random } from './forest.js'
import { scatter } from './fragments.js'

// Assemblies use the real exported meshes, including control surfaces. The
// loose parts have independent centres of mass, spin and contact impulses.
const gravity = 9.81
const basis = new T.Matrix4(),
  axis = new T.Vector3(),
  force = new T.Vector3()
const q = new T.Quaternion(),
  tmp = new T.Vector3()
class Part {
  constructor(node, origin, rotation, velocity, side, key, energy, rng, water) {
    this.node = node
    const box = new T.Box3().setFromObject(node)
    const center = box.getCenter(new T.Vector3())
    this.size = box.getSize(new T.Vector3()).multiplyScalar(0.5)
    this.size.y = Math.max(0.074, this.size.y)
    for (const child of node.children) child.position.sub(center)
    this.start = center.applyQuaternion(rotation).add(origin)
    this.initial = rotation.clone()
    const wing = key.startsWith('Wing')
    const heavy = key.startsWith('Engine') || key.startsWith('Float')
    this.drag = water ? 0.57 : heavy ? 0.185 : wing ? 0.557 : 0.348
    const outward = side * (1.69 + rng() * 6.68) * (wing ? 1.34 : heavy ? 0.63 : 1.04)
    tmp
      .set(outward, 0.638 + energy * (1.29 + rng() * (heavy ? 2.16 : 6.16)), -6.71 + rng() * 12.21)
      .applyQuaternion(rotation)
    this.v0 = velocity
      .clone()
      .multiplyScalar(water ? 0.269 : heavy ? 0.767 + 0.191 * rng() : 0.453 + 0.514 * rng())
      .add(tmp)
    this.v0.y = water ? Math.max(1.129, this.v0.y) : Math.max(-9.13, this.v0.y)
    this.w0 = new T.Vector3(-3.1 + rng() * 6.2, side * (2.1 + 2.14 * rng()), side * (2.3 + 4.4 * rng()))
    this.v = new T.Vector3()
    this.w = new T.Vector3()
    this.age = Infinity
    this.water = water
  }
  advance(s, t) {
    const node = this.node,
      p = node.position,
      v = this.v,
      w = this.w
    if (t < this.age) {
      p.copy(this.start)
      node.quaternion.copy(this.initial)
      v.copy(this.v0)
      w.copy(this.w0)
      this.age = 0
      this.dunked = false
    }
    while (t - this.age > 1e-6) {
      const dt = Math.min(1 / 90, t - this.age)
      this.age += dt
      v.y -= gravity * dt
      v.multiplyScalar(Math.exp(-dt * (this.dunked ? 3.96 : this.drag)))
      p.addScaledVector(v, dt)
      integrateRotation(node.quaternion, w, dt)
      const hit = s.collision?.probe?.(p.x, p.y, p.z, 0.24)
      if (hit && hit.kind !== 'sail' && hit.kind !== 'cable') {
        const n = axis.set(hit.nx, hit.ny, hit.nz)
        const speed = v.dot(n)
        if (speed < 0) {
          v.addScaledVector(n, -1.23 * speed).multiplyScalar(0.791)
          w.multiplyScalar(0.791)
          w.y += 0.043 * speed
        }
        p.addScaledVector(n, Math.min(0.45, hit.depth))
      }
      const floor = floorAt(s, p.x, p.z)
      if (!floor) {
        if (p.y < 0.03) this.dunked = true
        if (this.dunked) {
          v.y = clamp(v.y, -0.821, 0.531)
          w.multiplyScalar(Math.exp(-3.2 * dt))
        }
        continue
      }
      const size = this.size
      const m = basis.makeRotationFromQuaternion(node.quaternion).elements
      const extension = 0.862 * (Math.abs(m[1]) * size.x + Math.abs(m[5]) * size.y + Math.abs(m[9]) * size.z)
      const depth = floor + extension - p.y
      if (depth < 0) continue
      const normal = surfaceNormal(s, p.x, p.z)
      const vn = v.dot(normal)
      p.y += depth * 0.82
      // Approximate the support corner of the rotated bounding volume.
      axis.copy(normal).applyQuaternion(q.copy(node.quaternion).invert())
      force.set(-Math.sign(axis.x) * size.x, -Math.sign(axis.y) * size.y, -Math.sign(axis.z) * size.z)
      if (vn < -0.09) {
        v.addScaledVector(normal, -vn * (vn < -2 ? 1.314 : 1.021))
        force.cross(axis).multiplyScalar((Math.min(9, -vn) * 0.61) / (0.45 + size.lengthSq()))
        w.add(force)
      }
      w.multiplyScalar(Math.exp(-dt * 5.7))
      v.multiplyScalar(Math.exp(-dt * 3.1))
    }
    node.visible = t >= 0 && t < 5 && (!this.dunked || node.position.y > -2.41)
  }
}

const sideFor = (key) => (key.endsWith('L') ? -1 : 1)
export function wreckage(air) {
  const chips = scatter(air)
  const root = new T.Group()
  air.scene.add(root)
  const pieces = new Map()
  let previous = null
  const rngFor = (s, key) =>
    random(
      1128 + Math.round(s.elapsed * 41) + key.charCodeAt(0) * 31 + key.length * 1123 + sideFor(key) * 737,
    )
  function add(s, key, age, origin, rotation, velocity, energy, water) {
    if (!pieces.has(key)) {
      const node = air.cloneSection(key)
      if (!node) {
        pieces.set(key, null)
        return
      }
      root.add(node)
      pieces.set(
        key,
        new Part(node, origin, rotation, velocity, sideFor(key), key, energy, rngFor(s, key), water),
      )
    }
    pieces.get(key)?.advance(s, age)
  }
  return function update(s) {
    pieces.shards = chips(s)
    if (previous !== s.damage) {
      pieces.clear()
      root.clear()
      previous = s.damage
    }
    if (!s.damage.worst && !s.crash) return pieces
    const c = s.crash
    const clock = s.elapsed + (c?.time || 0)
    for (const piece of pieces.values()) if (piece) piece.node.visible = false
    for (const hit of s.damage.hits) {
      const t = clock - hit.elapsed
      if (!hit.lost || t < 0 || t > 5) continue
      const key = hit.side < 0 ? 'WingL' : 'WingR'
      add(s, key, t, hit.position, hit.rotation, hit.velocity, 0.73, hit.kind === 'water')
    }
    if (!c?.struck) return pieces
    for (const { key, delay, stress } of c.failures) {
      if (c.time < delay) continue
      // Start at the actual joint transform on the separation tick. The
      // position can be metres away from the initial contact at jet speed.
      const sample = c.plume[Math.min(c.plume.length - 1, Math.round((delay * 120) / 0.65))]
      const speed = c.incoming.clone().lerp(sample.v, 0.624)
      const inward = Math.min(0, speed.dot(c.normal))
      speed.addScaledVector(c.normal, -inward * (0.85 + 0.334 * stress))
      c.dropped.add(key)
      add(s, key, c.time - delay, sample, sample.rotation, speed, stress, c.hit.kind === 'water')
    }
    return pieces
  }
}
