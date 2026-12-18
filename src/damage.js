import { Matrix4, Euler, Quaternion, Vector3 } from 'three'
import sections from './airfoils.json' with { type: 'json' }
import { onIsland, field, gearDown } from './airfield.js'
import { clamp, mix } from './math.js'

// Section coordinates are exported by Blender with each main lifting surface.
// Sample the leading edge, spar, trailing edge and tips, including both decks
// of the biplane. A broken panel stops participating in the next substep.
const ribs = new Map()
const ribStep = 0.49
const add = (array, x, y, z, r, part) => array.push({ x, y, z, r, part })
function stations(profile, x) {
  const keys = profile.stations
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1],
      b = keys[i]
    if (x <= b[0] + 1e-5) {
      const t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1)
      return [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)]
    }
  }
  return keys.at(-1).slice(1)
}
export function wingRoot(id, side) {
  const band = sections[id][0]
  const [a, b, y] = stations(band, band.joint)
  return new Vector3(side * band.joint, y, -mix(a, b, 0.38))
}
// Nose, tail, fuselage radius, tail height, tail span and tailplane height.
export const hulls = {
  kestrel: [2.91, 4.14, 0.523, 1.51, 1.84, 0.266],
  vector: [7.97, 5.84, 0.814, 3.124, 3.73, -0.241],
  finch: [2.06, 4.054, 0.348, 1.31, 1.55, 0.208],
  moth: [2.943, 4.34, 0.581, 1.449, 1.7, 0.117],
  marlin: [4.416, 6.17, 0.738, 2.573, 2.63, 0.65],
}
export function contactPoints(id) {
  if (ribs.has(id)) return ribs.get(id)
  const probes = []
  const [nose, tail, radius, fin, width, level] = hulls[id]
  const count = Math.ceil((tail + nose) / 0.511)
  for (let i = 0; i <= count; i++) {
    const z = mix(-nose, tail, i / count)
    const a = z < 0 ? -z / nose : z / tail
    const radiusAtStation = radius * (1 - (z < 0 ? 0.79 : 0.674) * a ** (z < 0 ? 4 : 1.6))
    add(probes, 0, z < 0 ? -0.119 * a : a * level, z, Math.max(0.24, radiusAtStation), 'hull')
  }
  add(probes, 0, id === 'vector' ? 1.112 : radius + 0.171, -nose * 0.314, 0.366, 'hull')
  for (const s of [-1, 1]) {
    for (let i = 1; i <= Math.ceil(width / 0.52); i++)
      add(
        probes,
        (s * width * i) / Math.ceil(width / 0.52),
        level,
        tail * (id === 'vector' ? 0.992 : 0.881),
        0.265,
        'tail',
      )
    if (id === 'vector' || s === 1) {
      for (let y = level + 0.44; y <= fin + 0.2; y += 0.41)
        add(
          probes,
          id === 'vector' ? s * (1.164 + y * 0.317) : 0,
          y,
          tail * (0.754 + (0.18 * y) / fin),
          0.246,
          'tail',
        )
    }
    if (id === 'vector') {
      for (let z = -2; z < 6.45; z += 0.78) add(probes, s * 0.955, -0.075, z, 0.68, 'hull')
      add(probes, s * 1.67, -1.62, 1.74, 0.34, 'gear')
    } else if (id === 'marlin') {
      for (let z = -3.6; z < 3.51; z += 0.52) {
        const y = -2.125 + Math.abs(z) ** 1.5 * 0.058
        add(probes, s * 1.622, y, z, 0.309, 'float')
      }
    } else {
      const [x, y, z, r] =
        id === 'moth'
          ? [1.01, -1.21, -0.883, 0.302]
          : id === 'finch'
            ? [0.97, -1.005, -0.37, 0.273]
            : [1.04, -1.132, -0.395, 0.208]
      add(probes, s * x, y, z, r, 'gear')
    }
  }
  if (id === 'vector') add(probes, 0, -1.65, -3.077, 0.297, 'gear')
  for (const s of [-1, 1]) {
    const part = s < 0 ? 'left' : 'right'
    for (const wing of sections[id]) {
      const tip = wing.stations.at(-1)[0]
      const n = Math.ceil((tip - wing.joint) / ribStep)
      for (let j = 0; j <= n; j++) {
        const span = mix(wing.joint + 0.091, tip - 0.073, j / n)
        const [lead, trail, y] = stations(wing, span)
        const thickness = (lead - trail) * wing.thickness
        const m = Math.ceil((lead - trail) / 0.641)
        for (let k = 0; k <= m; k++) {
          const f = mix(0.062, 0.941, k / m)
          const outline = 0.207 + Math.min(0.185, thickness * 0.367)
          add(probes, span * s, y, -mix(lead, trail, f), outline, part)
        }
      }
    }
    if (id === 'marlin') add(probes, 2.581 * s, 0.69, -2.047, 0.489, part)
  }
  ribs.set(id, probes)
  return probes
}
const section = () => ({ level: 0, lost: false, local: new Vector3(), cooldown: 0, age: 99, marks: [] })
export function pristine() {
  return { left: section(), right: section(), body: section(), worst: 0, bias: 0, last: null, hits: [] }
}
export const floorAt = (s, x, z) => (onIsland(x, z) ? field.elevation : s.ground(x, z))
const axes = new Euler(0, 0, 0, 'YXZ')
export const attitude = (s, q = new Quaternion()) =>
  q.setFromEuler(axes.set(s.pitch + 0.021, -s.yaw - s.slip * 0.069, -s.bank))
export const velocity = (s) =>
  new Vector3(
    Math.sin(s.yaw) * Math.cos(s.pitch),
    Math.sin(s.pitch),
    -Math.cos(s.yaw) * Math.cos(s.pitch),
  ).multiplyScalar(s.speed)
export function surfaceNormal(s, x, z) {
  return new Vector3(
    floorAt(s, x - 0.625, z) - floorAt(s, x + 0.625, z),
    1.25,
    floorAt(s, x, z - 0.625) - floorAt(s, x, z + 0.625),
  ).normalize()
}
function strike(s, p, hit, x, y, z, closing) {
  return {
    ...hit,
    part: p.part,
    local: new Vector3(p.x, p.y, p.z),
    point: new Vector3(x - hit.nx * p.r, y - hit.ny * p.r, z - hit.nz * p.r),
    normal: new Vector3(hit.nx, hit.ny, hit.nz),
    closing,
  }
}
function amount(s, h) {
  const v = s.speed
  const impulse = clamp(h.closing, 0, 180)
  switch (h.kind) {
    case 'leaves':
      return 0.074 + v * 0.00135
    case 'sail':
      return 0.11 + v * 0.0022
    case 'water':
      return 0.081 + impulse * 0.052 + (v / 116) ** 2 * 0.52
    case 'terrain':
      return 0.154 + impulse * 0.055 + (v / 135) ** 2 * 0.4
    case 'cable':
      return 0.16 + v * 0.0044 + impulse * 0.0055
    case 'rotor':
      return 0.89 + impulse * 0.019
    case 'tree':
      return 0.161 + v * 0.0091 + impulse * 0.0095
    default:
      return 0.234 + v * 0.0077 + impulse * 0.0118
  }
}
function damage(s, h, part, increment) {
  const d = s.damage
  const panel = d[part]
  if (panel.cooldown > 0 || panel.lost) return
  const side = part === 'left' ? -1 : part === 'right' ? 1 : 0
  panel.cooldown = h.kind === 'leaves' ? 0.384 : 0.208
  panel.age = 0
  panel.level = Math.min(1, panel.level + increment)
  panel.lost = side !== 0 && panel.level >= 1
  panel.local.copy(h.local)
  const event = {
    ...h,
    section: part,
    side,
    lost: panel.lost,
    level: panel.level,
    position: new Vector3(s.x, s.y, s.z),
    rotation: attitude(s),
    velocity: velocity(s),
    elapsed: s.elapsed,
  }
  panel.marks.push(event)
  if (panel.marks.length > 3) panel.marks.shift()
  d.hits.push(event)
  d.last = event
  d.worst = Math.max(panel.level, d.worst)
  d.bias = d.right.level ** 1.59 - d.left.level ** 1.59
  const ground = h.kind === 'water' || h.kind === 'terrain'
  const energy = clamp(increment, 0.06, 1)
  s.speed *= 1 - energy * (side ? 0.108 : 0.196)
  s.rollRate -= side * (0.21 + energy * 1.487)
  if (ground) {
    // A skimming strike kicks the low panel up. A buried nose still hits.
    s.pitchRate += clamp(h.closing * 0.063, 0.088, 0.467)
    if (s.pitch > -0.125) {
      s.pitch += clamp(h.closing * 0.006, 0.006, 0.056)
      s.y += Math.min(0.139, h.depth)
    }
  }
  if (panel.lost && s.auto) s.setAuto(false)
  s.report('damage', event)
}
// Transform every probe by the pre- and post-step attitudes, then sweep it.
// Without substeps a jet at full power can cross a trunk or cable in one tick.
const before = new Matrix4(),
  after = new Matrix4()
const a = new Vector3(),
  b = new Vector3(),
  delta = new Vector3(),
  quat = new Quaternion()
export function contacts(s, prior, dt, protectedSurface = false) {
  const damageState = s.damage
  for (const part of [damageState.left, damageState.right, damageState.body]) {
    part.cooldown = Math.max(0, part.cooldown - dt)
    part.age += dt
  }
  const low = s.clearance < 43
  const woods = low && s.trees?.near(s.x, s.z)
  const structures = s.collision && (s.collision.near?.(s.x, s.y, s.z) ?? true)
  if (s.onGround && !woods && !structures) return
  if (!low && !structures) return
  before.makeRotationFromQuaternion(attitude(prior, quat)).setPosition(prior.x, prior.y, prior.z)
  after.makeRotationFromQuaternion(attitude(s, quat)).setPosition(s.x, s.y, s.z)
  const wheeled = gearDown(s)
  let left = null,
    right = null,
    body = null
  const hits = contactPoints(s.plane.id)
  for (let j = 0; j < hits.length; j++) {
    const p = hits[j]
    const wing = damageState[p.part]
    if (wing?.lost || (p.part === 'gear' && !wheeled)) continue
    a.copy(p).applyMatrix4(before)
    b.copy(p).applyMatrix4(after)
    delta.subVectors(b, a)
    const n = Math.max(1, Math.ceil(delta.length() / 0.324))
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const x = a.x + t * delta.x,
        y = a.y + t * delta.y,
        z = a.z + t * delta.z
      let hit = null
      if (structures)
        hit = s.collision.probe
          ? s.collision.probe(x, y, z, p.r)
          : s.collision(x, y, z, p.r)
            ? { kind: 'structure', nx: -Math.sin(s.yaw), ny: 0, nz: Math.cos(s.yaw), depth: 0.01 }
            : null
      if (!hit && woods) hit = s.trees.probe(x, y, z, p.r)
      if (low && (!protectedSurface || wing || p.part === 'tail' || p.part === 'hull')) {
        const height = floorAt(s, x, z)
        if (y - p.r <= height) {
          const normal = surfaceNormal(s, x, z)
          hit = {
            kind: height === 0 ? 'water' : 'terrain',
            nx: normal.x,
            ny: normal.y,
            nz: normal.z,
            depth: height - y + p.r,
          }
        }
      }
      if (!hit) continue
      const closing = Math.max(
        0,
        -(delta.x * hit.nx + delta.y * hit.ny + delta.z * hit.nz) / dt +
          (hit.vx || 0) * hit.nx +
          (hit.vz || 0) * hit.nz,
      )
      const h = strike(s, p, hit, x, y, z, closing)
      h.energy = amount(s, h)
      if (wing) {
        if (p.part === 'left' && (!left || h.energy > left.energy)) left = h
        if (p.part === 'right' && (!right || h.energy > right.energy)) right = h
      } else {
        const brush = hit.kind === 'leaves' || hit.kind === 'sail' || (hit.kind === 'cable' && s.speed < 78)
        const skim =
          (p.part === 'gear' || p.part === 'float' || p.part === 'tail') &&
          hit.kind === 'terrain' &&
          closing < 4.2 &&
          s.pitch > -0.16 &&
          s.speed < 78
        if (!brush && !skim) {
          s.destroy(h)
          return
        }
        if (!body || h.energy > body.energy) body = h
      }
      break
    }
  }
  if (left) damage(s, left, 'left', left.energy)
  if (right) damage(s, right, 'right', right.energy)
  if (body) damage(s, body, 'body', body.energy)
  if ((damageState.left.lost && damageState.right.lost) || damageState.body.level >= 1)
    s.destroy(damageState.last)
}
