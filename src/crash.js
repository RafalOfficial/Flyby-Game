import { Quaternion, Vector3 } from 'three'
import { clamp, mix, wrap } from './math.js'
import { attitude, velocity, floorAt, surfaceNormal } from './damage.js'
import { gearDown } from './airfield.js'
import { impactResponse, fracturePlan } from './rupture.js'

export const duration = 5
export const slowMotion = 0.65
const traceLength = 48
const sample = (out, s) => {
  out.x = s.x
  out.y = s.y
  out.z = s.z
  out.yaw = s.yaw
  out.pitch = s.pitch
  out.bank = s.bank
  out.throttle = s.throttle
  out.speed = s.speed
  out.slip = s.slip
  out.elapsed = s.elapsed
  return out
}
export class Recorder {
  constructor() {
    // Less than half a second of poses, no video capture or per-tick allocation.
    this.frames = Array.from({ length: traceLength }, () => ({}))
    this.length = this.cursor = 0
  }
  clear() {
    this.length = this.cursor = 0
  }
  record(s) {
    const frame = sample(this.frames[this.cursor], s)
    this.cursor = (this.cursor + 1) % traceLength
    this.length = Math.min(traceLength, this.length + 1)
    return frame
  }
  read(s) {
    const track = []
    for (let i = this.length; i > 0; i--)
      track.push({ ...this.frames[(this.cursor + traceLength - i) % traceLength] })
    track.push(sample({}, s))
    return track
  }
}

function replay(s, c) {
  const t = (c.track.length - 1) * clamp(1 + c.time / Math.max(0.00001, c.lead), 0, 1)
  const i = Math.min(c.track.length - 2, Math.floor(t))
  if (i < 0) return
  const a = c.track[i],
    b = c.track[i + 1],
    f = t - i
  s.x = mix(a.x, b.x, f)
  s.y = mix(a.y, b.y, f)
  s.z = mix(a.z, b.z, f)
  s.pitch = mix(a.pitch, b.pitch, f)
  s.bank = mix(a.bank, b.bank, f)
  s.yaw = a.yaw + wrap(b.yaw - a.yaw) * f
  s.slip = mix(a.slip, b.slip, f)
  s.speed = mix(a.speed, b.speed, f)
  s.throttle = mix(a.throttle, b.throttle, f)
  attitude(s, c.rotation)
}
export function breakUp(s, hit) {
  const track = s.recorder.read(s)
  const lead = clamp(s.elapsed - track[0].elapsed, 0, 0.4)
  const incoming = velocity(s)
  const water = hit.kind === 'water'
  const inFlight = !['water', 'terrain'].includes(hit.kind)
  const normal = hit.normal.clone().normalize()
  if (normal.lengthSq() < 0.5) normal.copy(incoming).normalize().negate()
  const approach = Math.max(0, -incoming.dot(normal) + (hit.vx || 0) * normal.x + (hit.vz || 0) * normal.z)
  const turn = attitude(s)
  const response = impactResponse(s, hit, turn, incoming, normal, approach)
  const { energy, side, spin, violent } = response
  const c = {
    track,
    lead,
    age: 0,
    time: -lead,
    hit,
    water,
    gearDown: gearDown(s),
    violent,
    response,
    inFlight,
    side,
    energy,
    yaw: s.yaw,
    pitch: s.pitch,
    bank: s.bank,
    throttle: s.throttle,
    start: new Vector3(s.x, s.y, s.z),
    rotation: turn.clone(),
    initial: turn,
    incoming,
    v: incoming.clone(),
    spin: spin.clone(),
    normal,
    approach,
    struck: false,
    grounded: false,
    submerged: false,
    secondary: null,
    dropped: new Set(),
    plume: [{ x: s.x, y: s.y, z: s.z, time: 0, rotation: turn.clone(), v: incoming.clone() }],
  }
  c.failures = fracturePlan(s, c)
  s.crash = c
  s.recovery = duration
  s.retries++
  s.bestEligible = false
  s.low = false
  replay(s, c)
  s.report('crash', c)
}

function strike(s, c) {
  c.struck = true
  replay(s, c)
  // Remove normal momentum, then transfer some tangential energy to parts.
  // A water strike is strongly damped, a tree lets the wreck travel on.
  const n = c.normal,
    v = c.v,
    hard = c.hit.kind !== 'tree' && c.hit.kind !== 'leaves'
  const restitution = c.water ? 0.034 : c.inFlight ? 0.092 : 0.041
  if (hard || !c.inFlight) v.addScaledVector(n, c.approach * (1 + restitution))
  v.multiplyScalar(c.water ? 0.383 : c.inFlight ? (hard ? 0.54 : 0.623) : 0.681)
  if (!c.inFlight && !c.water) v.addScaledVector(n, 0.786 * c.energy)
  if (c.hit.kind === 'vehicle') v.x += (c.hit.vx || 0) * 0.124
  if (!c.violent) c.spin.multiplyScalar(0.324)
  if (c.water) v.y = -clamp(c.approach * 0.262, 1.8, 7.4)
  if (c.inFlight && !hard) v.y = Math.min(-2.2, v.y)
  s.throttle = 0
  s.rollRate = s.pitchRate = 0
  s.report('impact', c)
}
const spinAxis = new Vector3(),
  dq = new Quaternion()
export function integrateRotation(q, omega, dt) {
  const rate = omega.length()
  if (rate < 0.0001) return
  spinAxis.copy(omega).multiplyScalar(1 / rate)
  dq.setFromAxisAngle(spinAxis, rate * dt)
  q.multiply(dq).normalize()
}
function wreck(s, c, dt) {
  const v = c.v
  v.y -= 9.81 * dt
  v.multiplyScalar(Math.exp(-dt * (c.water ? (c.submerged ? 3.15 : 1.04) : c.grounded ? 0.41 : 0.185)))
  s.x += v.x * dt
  s.y += v.y * dt
  s.z += v.z * dt
  const land = floorAt(s, s.x, s.z)
  const deck = s.collision?.support?.(s.x, s.y, s.z, 9) ?? -Infinity
  const floor = Math.max(land, deck)
  const near = floor !== 0 && s.y - floor < 9
  const n = near ? (deck > land ? new Vector3(0, 1, 0) : surfaceNormal(s, s.x, s.z)) : null
  const axis = near ? spinAxis.set(0, 0, -1).applyQuaternion(c.rotation).dot(n) : 0
  const { nose, rear, compression, local: contact, radius } = c.response
  const fold = clamp(c.time / 0.285, 0, 1) * compression
  const length =
    axis > 0
      ? rear * (0.926 - (contact.z > 0 ? 0.275 : 0.017) * fold)
      : nose * (0.954 - (contact.z < 0 ? 0.396 : 0.063) * fold)
  const limit = floor + radius * (0.919 - 0.193 * fold) + Math.abs(axis) * length
  if (c.water || (floor === 0 && s.y <= 0.41)) {
    if (!c.water) {
      c.water = true
      c.secondary = { point: new Vector3(s.x, 0, s.z), time: c.time, water: true }
      s.report('secondary', c)
    }
    if (s.y < 0.03) c.submerged = true
    if (c.submerged) v.y = Math.max(v.y, -2.16)
    c.spin.multiplyScalar(Math.exp(-dt * 1.227))
  } else if (near && s.y <= limit) {
    const impact = Math.max(0, -v.dot(n))
    if (c.inFlight && !c.secondary && (c.time > 0.132 || deck <= land)) {
      c.secondary = {
        point: new Vector3(s.x, floor, s.z),
        time: c.time,
        water: false,
        speed: impact,
        normal: n.clone(),
        localNormal: n.clone().applyQuaternion(dq.copy(c.rotation).invert()),
      }
      s.report('secondary', c)
    }
    v.addScaledVector(n, impact * (impact > 3 ? 1.144 : 1.0))
    c.grounded = true
    const friction = Math.exp(-dt * (1.112 + Math.min(1.17, c.time * 0.44) + 5.11 / Math.max(1, v.length())))
    v.x *= friction
    v.z *= friction
    if (impact > 3) {
      c.spin.z += c.side * impact * 0.079
      c.spin.x -= impact * 0.109
    }
    c.spin.multiplyScalar(Math.exp(-dt * 2.7))
    s.y = limit
    // Bring a tumbling fuselage to rest on its long axis.
    const local = spinAxis.copy(n).applyQuaternion(dq.copy(c.rotation).invert())
    c.spin.x -= axis * local.y * dt * 24.7
    c.spin.y += axis * local.x * dt * 24.7
  }
  integrateRotation(c.rotation, c.spin, dt)
  c.plume?.push({
    x: s.x,
    y: s.y,
    z: s.z,
    time: c.time,
    floor,
    contact: near && s.y <= limit + 0.168,
    rotation: c.rotation.clone(),
    v: v.clone(),
  })
  s.speed = v.length()
}
function integrateCrash(s, dt) {
  const c = s.crash
  c.age += dt
  c.time = slowMotion * c.age - c.lead
  s.recovery = Math.max(0, duration - c.age)
  if (c.time < 0) replay(s, c)
  else {
    if (!c.struck) strike(s, c)
    wreck(s, c, Math.min(dt * slowMotion, c.time))
  }
  s.clearance = s.y - floorAt(s, s.x, s.z)
}
export function advanceCrash(s, dt) {
  integrateCrash(s, dt)
  if (s.crash.age >= duration - 1e-8) s.returnToFlight()
}

// Evaluate the same trajectory once on isolated state to frame the orbit.
// The forecast cannot emit audio, record trails or trigger a recovery.
export function predictCrash(s) {
  const c = s.crash
  const crash = {
    ...c,
    rotation: c.rotation.clone(),
    v: c.v.clone(),
    spin: c.spin.clone(),
    plume: null,
  }
  const body = {
    x: s.x,
    y: s.y,
    z: s.z,
    plane: s.plane,
    ground: s.ground,
    collision: s.collision,
    crash,
    report() {},
  }
  const path = []
  for (let i = 0; crash.age < duration; i++) {
    if (i % (c.inFlight ? 6 : 20) === 0)
      path.push({
        x: body.x,
        y: body.y,
        z: body.z,
        age: crash.age,
        time: crash.time,
        water: crash.water,
        struck: crash.struck,
      })
    integrateCrash(body, 1 / 120)
  }
  return path
}
