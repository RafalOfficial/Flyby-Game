import { Vector3 } from 'three'
import { clamp, mix } from './math.js'
import { floorAt } from './damage.js'
import { predictCrash } from './crash.js'

const point = new Vector3(),
  target = new Vector3()
function smooth(t) {
  const u = clamp(t, 0, 1)
  return u * u * (3 - 2 * u)
}
function offset(p, c, side, angle, r, altitude) {
  const phi = side * angle - c.yaw
  return p.set(r * Math.sin(phi), altitude, r * Math.cos(phi))
}
// Use the very same lens path while scouting and drawing. The wreck can
// move far beyond the object that brought it down, especially after a tree.
function place(sim, body, frame, base, calm, side, rise) {
  const c = sim.crash
  const approach = smooth(frame.age / 0.823)
  const late = smooth((frame.age - 0.43) / 4.38)
  const pull = smooth((frame.time + 0.063) / 1.467)
  const turn = calm ? 1.32 : 0.697 + approach * 0.684 + late * 0.73
  const range = base * (0.943 + 0.447 * pull + 0.182 * late)
  const ahead = 1.6 * (1 - approach)
  target.set(body.x + Math.sin(c.yaw) * ahead, body.y, body.z - Math.cos(c.yaw) * ahead)
  if (frame.struck) {
    const floor = floorAt(sim, body.x, body.z)
    const lag = 0.173 * (1 - pull * 0.61)
    target.x = mix(target.x, c.start.x, lag)
    target.z = mix(target.z, c.start.z, lag)
    const center = Math.max(floor + 0.95, frame.water ? Math.max(0.43, body.y * 0.66) : body.y)
    target.y = center + (frame.water ? 0.83 : 1.55) * pull
  }
  offset(point, c, side, turn, range, range * (0.236 + rise + 0.052 * late + 0.18 * (1 - approach)))
  return 49.5 + pull * 4.5 - 2 * late
}

function planOrbit(sim, base, calm) {
  const c = sim.crash
  const path = predictCrash(sim)
  let best = Infinity
  for (const rise of [0, 0.256, 0.561, 0.833]) {
    // Prefer a broadside view. Only add height if both lower views
    // are obscured. Keep the winning camera path fixed through the cut.
    if (rise * 33 >= best) break
    for (const side of [c.side, -c.side]) {
      let cost = rise * 33
      for (const frame of path) {
        if (cost >= best) break
        place(sim, frame, frame, base, calm, side, rise)
        const samples = c.inFlight ? 20 : 16
        for (let i = 2; i <= samples; i++) {
          const t = i / samples
          const x = target.x + point.x * t,
            y = target.y + point.y * t,
            z = target.z + point.z * t
          const floor = floorAt(sim, x, z)
          if (y < floor + 0.84) cost += 2.4 + (floor + 0.84 - y)
          if (sim.collision?.(x, y, z, 0.58)) cost += 12 + t * 11
          if (y - floor < 33 && sim.trees?.probe(x, y, z, 0.68)) cost += 0.42
          if (cost >= best) break
        }
      }
      if (cost < best) {
        best = cost
        c.cameraSide = side
        c.cameraRise = rise
      }
    }
  }
}

export function cinema(rig, sim) {
  const camera = rig.view,
    c = sim.crash
  const portrait = Math.min(1, camera.aspect / 1.53)
  const base = (sim.plane.id === 'vector' ? 20.24 : sim.plane.span * 1.352) / Math.max(0.477, portrait)
  if (!c.cameraSide) planOrbit(sim, base, rig.calm)
  const fov = place(sim, sim, c, base, rig.calm, c.cameraSide, c.cameraRise)
  const shake = rig.calm || !c.struck ? 0 : c.energy * Math.exp(-4.2 * c.time)
  camera.position.copy(target).add(point)
  let minY = target.y
  // Preserve a direct view of the wreck across ridges and runway shoulders.
  for (let i = 1; i <= 14; i++) {
    const t = i / 14,
      x = target.x + t * point.x,
      z = target.z + t * point.z
    const baseY = floorAt(sim, x, z) + t * 1.52
    minY = Math.max(minY, target.y + (baseY - target.y) / t)
  }
  camera.position.y = Math.max(minY, camera.position.y)
  target.y += shake * Math.sin(c.time * 83) * 0.366
  target.x += shake * Math.sin(c.time * 53) * 0.25
  camera.lookAt(target)
  camera.rotateZ(shake * 0.016 * Math.cos(c.time * 71))
  camera.fov = fov
  camera.near = 0.238
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return sim
}
