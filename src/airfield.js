import { clamp, damp, wrap } from './math.js'

// Runway 36 has a parallel buoyed water lane on the east side.
export const field = { x: -1125, waterX: -854, north: 20140, length: 1340, elevation: 4.2, width: 56 }
export const isFloat = (plane) => plane.id === 'marlin'
export const axis = (plane) => (isFloat(plane) ? field.waterX : field.x)
export const gearHeight = (plane) =>
  ({ kestrel: 1.35, vector: 1.98, finch: 1.31, moth: 1.52, marlin: 2.26 })[plane.id]
export const surface = (plane) => (isFloat(plane) ? 0 : field.elevation)
export const onStrip = (x, z) =>
  Math.abs(field.x - x) < field.width / 2 && -z >= field.north && -z <= field.north + field.length
export const onIsland = (x, z) =>
  x > field.x - 106 && x < field.x + 166 && -z >= field.north - 39 && -z < field.north + field.length + 40
export const approachZone = (s) =>
  Math.abs(axis(s.plane) - s.x) < 162 &&
  -s.z > field.north - 1350 &&
  -s.z < field.north + field.length + 105 &&
  s.y < 178
// Only the Vector retracts its wheels. Use one deployment rule for the
// visible rig, contact probes and the set of parts exposed on impact.
export const gearDown = (s) =>
  s.plane.id !== 'vector' || (s.free && (s.landing || s.onGround || approachZone(s)))
export const approachPlane = (s) => {
  const x = axis(s.plane)
  s.x = x
  s.y = surface(s.plane) + gearHeight(s.plane) + 61.75
  s.z = -(field.north - 790)
  s.pitch = -0.065
  s.yaw = 0
}
// A change of aircraft should not cost the player a nearly finished approach.
// Transfer floats to the parallel lane, preserving height above the contact surface.
export function transfer(s, previous) {
  const next = s.plane
  if (isFloat(previous) !== isFloat(next)) {
    const along = -s.z - field.north
    // A Marlin moored outside the airport has no nearby pavement for wheels.
    if (
      (s.onGround && (along < 0 || along > field.length)) ||
      Math.abs(s.x - axis(previous)) > 160 ||
      along < -1350 ||
      along > field.length + 105
    ) {
      s.landing = true
      s.spawn()
      return
    }
    s.x = axis(next) + clamp(s.x - axis(previous), -18, 18)
  }
  s.y += surface(next) + gearHeight(next) - surface(previous) - gearHeight(previous)
  s.clearance = s.y - surface(next)
  if (s.onGround) {
    s.speed = Math.min(s.speed, next.max)
    return
  }
  s.speed = next.scenic * clamp(s.speed / previous.scenic, 0.76, 1.32)
  s.throttle = clamp((s.speed - next.min) / (next.max - next.min), 0, 1)
}
export function approachGuidance(s) {
  const f = s.plane
  const remain = field.north + s.z + 160
  const dx = axis(f) - s.x
  const course = Math.atan2(dx, Math.max(83, s.speed * 3.1))
  const error = wrap(course - s.yaw)
  const bank = clamp(Math.atan((error * s.speed * 0.946) / s.gravity), -0.67, 0.67)
  const agl = s.y - surface(f) - gearHeight(f)
  const glide = 0.065 * Math.max(0, remain)
  const flare = clamp(agl / 5, 0.28, 1)
  const sink = clamp((glide - agl) * 0.64 - s.speed * 0.065, -s.speed * 0.26, s.speed * 0.21) * flare
  const speed = f.min * 1.42
  return {
    bank,
    pitch: Math.asin(sink / Math.max(1, s.speed)),
    yaw: clamp(error * 0.5, -0.4, 0.4),
    throttle: (speed - f.min) / (f.max - f.min),
  }
}

export function contact(sim) {
  const f = sim.plane
  const water = isFloat(f)
  const valid = water ? sim.ground(sim.x, sim.z) === 0 && !onIsland(sim.x, sim.z) : onStrip(sim.x, sim.z)
  const agl = sim.y - surface(f) - gearHeight(f)
  if (!valid) {
    if (onIsland(sim.x, sim.z) && sim.y < field.elevation + 1.5) {
      sim.recover('terrain')
      return true
    }
    return false
  }
  if (agl > 0) return true
  const sink = Math.max(0, -Math.sin(sim.pitch) * sim.speed)
  const straight = water || Math.abs(Math.sin(sim.yaw)) < 0.32
  if (!straight || sink > 5.6 || Math.abs(sim.bank) > 0.245 || sim.speed > f.min * 2.7) {
    sim.recover('hard')
    return true
  }
  sim.y = surface(f) + gearHeight(f)
  sim.onGround = true
  sim.setAuto(false)
  sim.level()
  sim.bank = sim.pitch = sim.rollRate = sim.pitchRate = sim.slip = sim.stall = sim.throttle = 0
  sim.low = false
  sim.report('landed', { sink, water })
  return true
}

export function roll(sim, dt, control) {
  const f = sim.plane
  sim.throttle = clamp(sim.throttle + control.thrust * dt * 0.59, 0, 1)
  const desired = sim.throttle * f.max
  const acceleration = f.id === 'vector' ? 14 : 7.6
  sim.speed += clamp(desired - sim.speed, -dt * 5.2, dt * acceleration)
  sim.slip = damp(sim.slip, control.yaw + control.bank * 0.63, 4, dt)
  sim.yaw = wrap(sim.yaw + sim.slip * Math.min(0.57, sim.speed * 0.056) * dt)
  const d = sim.speed * dt
  sim.x += Math.sin(sim.yaw) * d
  sim.z -= Math.cos(sim.yaw) * d
  sim.travel += d
  sim.clearance = gearHeight(f)
  if (Math.abs(sim.x) > 10500 || sim.z > 6500 || sim.z < -26900) {
    sim.recover('boundary')
  } else if (
    sim.collision?.(sim.x, sim.y, sim.z) ||
    (isFloat(f) ? sim.ground(sim.x, sim.z) > 0 || onIsland(sim.x, sim.z) : !onStrip(sim.x, sim.z))
  ) {
    sim.recover(sim.collision?.(sim.x, sim.y, sim.z) ? 'obstacle' : 'overrun')
  } else if (control.pitch > 0.18 && sim.speed >= f.min * 1.27) {
    sim.onGround = false
    sim.landing = false
    sim.pitch = 0.13
    sim.y += 0.21
    sim.trimPitch = 0.13
    sim.report('lift')
  }
}
