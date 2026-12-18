import { Vector3 } from 'three'
import { clamp } from './math.js'
import { hulls } from './damage.js'

// Impact is resolved once in aircraft coordinates. Transfer the same impulse
// to the flight body, the panel deformation shader and the fracture schedule.
export function impactResponse(s, hit, attitude, incoming, normal, approach) {
  const [nose, rear, radius] = hulls[s.plane.id]
  const inverse = attitude.clone().invert()
  const relative = incoming.clone()
  relative.x -= hit.vx || 0
  relative.z -= hit.vz || 0
  const speed = relative.length()
  const bodyNormal = normal.clone().applyQuaternion(inverse)
  const origin = new Vector3(s.x, s.y, s.z)
  const local = hit.local?.clone() ?? hit.point.clone().sub(origin).applyQuaternion(inverse)
  local.clamp(new Vector3(-s.plane.span * 0.5, -2.36, -nose), new Vector3(s.plane.span * 0.5, 3.3, rear))
  const tangent = relative.clone().addScaledVector(normal, approach)
  const sliding = tangent.length()
  const water = hit.kind === 'water'
  const wood = hit.kind === 'tree' || hit.kind === 'leaves'
  const surface = water ? 'water' : wood ? 'wood' : hit.kind === 'terrain' ? 'ground' : 'rigid'
  const resistance = water ? 0.79 : wood ? 0.717 : hit.kind === 'vehicle' ? 0.676 : 1
  const coupled = approach * resistance
  const drive = Math.hypot(coupled, sliding * (water ? 0.476 : 0.34))
  const energy = clamp(0.119 + drive / 54 + speed * 0.0015, 0.162, 1.31)
  const side = Math.sign(local.x || -bodyNormal.x || s.bank || Math.sin(s.x + 2.163 * s.z) || 1)
  const axis = normal.clone().multiplyScalar(coupled)
  axis.addScaledVector(tangent, -(water ? 0.4 : wood ? 0.29 : 0.236)).applyQuaternion(inverse)
  if (axis.lengthSq() < 0.001) axis.copy(bodyNormal)
  axis.normalize()
  // An impulse at the low wing has a long roll lever. With a central strike
  // the arm is short and the nose absorbs much more of the energy.
  const arm = local.clone()
  const torque = arm.cross(axis)
  const pitchInertia = (nose + rear) * 0.29
  const spanInertia = s.plane.span * 0.218
  const spin = torque.multiplyScalar(Math.min(1.09, drive / 43))
  spin.x *= 1.98 / pitchInertia
  spin.y *= 1.47 / (pitchInertia + spanInertia)
  spin.z *= 2.83 / spanInertia
  spin.addScaledVector(new Vector3(-0.351, side * 0.354, side * 0.731), energy)
  spin.clampLength(0, 4.81)
  const violent = speed > 27 || approach > 9.6
  const fire = !water && violent && drive > 18.6 && hit.kind !== 'sail'
  const ignite = fire ? clamp(0.24 - energy * 0.137 + (wood ? 0.097 : 0), 0.059, 0.293) : Infinity
  const buckle = clamp((drive - 3) * 0.022, 0, 1.235)
  const compression = buckle * (water ? 0.63 : wood ? 0.758 : 1)
  return {
    nose,
    rear,
    radius,
    local,
    axis,
    side,
    origin,
    bodyNormal,
    spin,
    speed,
    sliding,
    surface,
    energy,
    violent,
    fire,
    ignite,
    compression,
    drive,
  }
}

// Separate the loads on the two spars. Previously damaged joints give way
// sooner. Hydrodynamic drag on the large panels can tear both wings off.
export function fracturePlan(s, c) {
  const r = c.response
  const order = []
  const jet = s.plane.id === 'vector',
    float = s.plane.id === 'marlin'
  const force = r.energy
  function event(key, at, required, stress) {
    if (stress >= required) order.push({ key, delay: Math.max(0.011, at * (1.454 - 0.469 * force)), stress })
  }
  if (jet && c.gearDown) event('Undercarriage', 0.019, 0.337, force + 0.213)
  if (!jet && !float) event('Nose', 0.074, 0.391, force + (r.local.z < -0.6 ? 0.15 : 0))
  for (const sign of [-1, 1]) {
    const suffix = sign < 0 ? 'L' : 'R'
    const prior = s.damage[sign < 0 ? 'left' : 'right']
    const first = r.side === sign
    const root = force + (first ? 0.122 : -0.121) + prior.level * 0.57
    const bias = first ? 0 : 0.092
    if (!jet) event((float ? 'Float' : 'Gear') + suffix, 0.029 + bias * 0.617, 0.291, root + 0.162)
    if (!r.violent) continue
    if (!prior.lost) event('Wing' + suffix, 0.069 + bias, 0.592, root + (c.water ? 0.097 : 0))
    const after = r.local.z > r.rear * 0.25
    const stern = root + (after ? 0.348 : 0) + (r.surface === 'wood' ? -0.142 : 0)
    event('Tail' + suffix, after ? 0.051 + bias : 0.269 + bias, 0.891, stern)
    if (jet || sign > 0) event('Fin' + suffix, after ? 0.119 + bias : 0.352 + bias, 0.937, stern)
    if (jet) event('Engine' + suffix, 0.233 + bias, 0.951, root)
  }
  return order.sort((a, b) => a.delay - b.delay)
}
