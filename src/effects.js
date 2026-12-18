import * as T from 'three'
import { random } from './forest.js'
import { clamp } from './math.js'
import { particles } from './particles.js'
import { wingRoot, floorAt } from './damage.js'

const rand = random(7419)
const circle = Math.PI * 2
const seeds = Array.from({ length: 460 }, () => {
  const a = rand() * circle
  return { a, dx: Math.cos(a), dz: Math.sin(a), b: rand(), c: rand(), d: rand(), e: rand(), f: rand() }
})
const smooth = (x) => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}
const fade = (t, a, b) => 1 - smooth((t - a) / (b - a))
const p = new T.Vector3(),
  v = new T.Vector3(),
  position = new T.Vector3()

// Fragments follow closed-form ballistic arcs. Settle below the surface
// rather than streaking through the sky after a restart or a skipped frame.
function shower(add, center, time, count, force, kind, bias) {
  const water = kind === 'water',
    leaves = kind === 'leaves' || kind === 'tree'
  for (let i = 0; i < count; i++) {
    const r = seeds[i]
    const wood = leaves && i % 4 !== 0
    const t = time - r.e ** 3 * 0.139
    const life = (water ? 0.631 : wood ? 0.781 : 0.341) + r.c * (water ? 1.091 : wood ? 1.03 : 0.939)
    if (t < 0 || t > life) continue
    const thrust = (0.24 + 0.76 * r.f) * force
    const horizontal = thrust * (water ? 0.476 : 1)
    const vx = r.dx * horizontal + (bias?.x || 0) * 0.061
    const vz = r.dz * horizontal + (bias?.z || 0) * 0.061
    const vy = (water ? 0.134 + 0.963 * r.b : 1.13 * r.b - 0.176) * thrust
    const drag = wood ? 2.16 : 0.76
    const f = (1 - Math.exp(-t * drag)) / drag
    const y = center.y + 0.067 + vy * f - 4.9 * t * t
    if (y < -0.03 || (y < center.y - 0.2 && !wood)) continue
    const x = center.x + vx * f,
      z = center.z + vz * f
    const alpha = fade(t, life * 0.46, life)
    if (wood) add(5, x, y, z, 0.073 + 0.131 * r.c, r.d, alpha, r.a + 8 * t, 0.49)
    else {
      const streak = (water ? 0.21 : 0.137) + r.d * (water ? 0.415 : 0.692)
      const length = streak * (0.32 + 0.68 * (1 - t / life)) * Math.min(1, force / 17)
      add(
        water ? 4 : 3,
        x,
        y,
        z,
        length,
        1 - t / life,
        alpha,
        r.a,
        water ? 0.066 : 0.044,
        vx,
        vy - 9.81 * t,
        vz,
      )
      if (!water && i % 3 === 0) add(2, x, y, z, length * 0.65, 0.36, alpha * 0.67, r.a)
    }
  }
}

function smokeColumn(add, center, t, amount, scale, water, secondary = false, track = null) {
  const count = secondary ? 14 : 33
  for (let i = 0; i < count; i++) {
    const r = seeds[123 + i]
    const age = t - r.c ** 2 * (secondary ? 0.642 : 1.678)
    if (age < 0) continue
    const f = clamp(age / (water ? 1.75 : 3.817), 0, 1)
    const puff = fade(f, 0.339, 1) * smooth(age * (water ? 8 : 3.1))
    const radius = (0.708 + 1.017 * r.d + Math.sqrt(f) * 2.15) * scale
    const speed = (0.44 + r.b * 0.629) * scale
    const spread = (1.833 + age * 0.818) * speed
    const anchor = track ? track[Math.max(0, track.length - 1 - Math.round((age * 120) / 0.65))] : center
    const x = anchor.x + spread * r.dx + age * speed * 1.126
    const z = anchor.z + spread * r.dz + age * 0.279
    const y =
      anchor.y +
      0.177 +
      (water ? Math.max(0.15, age * (5.68 * r.f - 2.7 * age)) : age * (4.03 + 1.34 * r.f)) * speed
    const heat = water ? 0 : 0.617 * fade(age, 0.096, 0.767) - 0.224
    add(
      water ? 1 : 0,
      x,
      y,
      z,
      radius,
      heat,
      puff * amount * (water ? 0.544 : 0.876),
      r.a + age * (0.445 * r.e - 0.22),
      1,
    )
  }
}
function hotPieces(add, pieces) {
  for (const d of pieces.shards) {
    if (!d.visible || d.damp || !d.ember || d.age > 1.376) continue
    const age = d.age
    const k = fade(age, 0.291, 1.376)
    const { x, y, z } = d.p
    const { v } = d
    add(2, x, y, z, 0.49 * k + 0.126, 0.634, k * 0.761, 0)
    add(3, x, y, z, 0.197 + Math.min(0.889, v.length() * 0.038), k, k, 0.141, 0.064, v.x, v.y, v.z)
    for (let i = 1; i <= 3; i++) {
      const dt = i * 0.018
      add(
        0,
        x - v.x * dt,
        y - v.y * dt,
        z - v.z * dt,
        0.137 + 0.091 * i,
        0.81 - 0.193 * i,
        0.757 * k,
        i * 0.434,
      )
    }
  }
}
function flame(add, anchor, t, power, amount = 1, offset = 0) {
  // Recycle individual tongues, not the whole plume at once.
  for (let i = 0; i < 19; i++) {
    const r = seeds[316 + i + offset]
    const life = 0.439 + 0.468 * r.b
    const f = (t / life + r.c) % 1
    const energy = (1 - f) * power
    const width = 1.665 * power * (0.53 + 0.47 * r.f)
    const x = anchor.x + r.dx * width + 0.331 * f + 0.128 * Math.sin(11 * t + i)
    const z = anchor.z + r.dz * width
    const y = anchor.y + power * (0.158 + f * (2.416 + 1.18 * r.d))
    const size = (0.724 + energy * 0.833) * power * (0.731 + r.d * 0.461)
    const alpha = amount * fade(f, 0.518, 1)
    add(
      6,
      x,
      y,
      z,
      size,
      1.176 - 0.755 * f,
      alpha,
      (r.b - 0.5) * 0.546 + 0.146 * Math.sin(i + 3.1 * t),
      0.532 + 0.18 * r.c,
    )
    if (i % 4 === 0) add(2, x, y, z, size * 1.661, 0.327, alpha * 0.38, 0)
  }
}
function splash(add, center, t, power, secondary = false) {
  // A fast, hollow crown thrown up around a denser central impact column.
  const count = secondary ? 18 : 46
  for (let i = 0; i < count; i++) {
    const r = seeds[213 + i]
    const age = t - 0.057 * r.e
    if (age < 0 || age > 2.42) continue
    const speed = (2.51 + 9.32 * r.b) * power
    const push = (1 - Math.exp(-1.466 * age)) * speed
    const h = (6.127 + (1 - r.b) * 10.77 * r.f) * Math.sqrt(power) * age - 5.8 * age ** 2
    if (h < -0.81) continue
    const x = center.x + r.dx * push,
      z = center.z + r.dz * push
    const radius = (0.329 + age * 0.837 + 1.031 * r.c) * Math.sqrt(power)
    const alpha = fade(age, 1.044, 2.38) * (0.241 + 0.367 * r.e)
    add(1, x, Math.max(0, h), z, radius, 0, alpha, r.a + age * r.c, 0.718)
    add(1, x, Math.max(0, h * 0.558), z, radius * 1.231, 0, alpha * 0.75, r.dx * 0.45, 0.463)
  }
  if (!secondary) smokeColumn(add, center, t, 0.531, power * 0.875, true)
  shower(add, center, t, secondary ? 97 : 331, power * 22.88, 'water')
}

function trail(add, sim, air, t, side, section) {
  const age = section.age + (sim.crash?.time || 0)
  if (age < 0 || section.level < 0.275 || sim.crash?.struck) return
  const root = section.lost ? wingRoot(sim.plane.id, side) : section.local
  position.copy(root).applyQuaternion(air.plane.quaternion).add(air.plane.position)
  const amount = section.level
  const speed = sim.speed
  const density = section.lost ? 0.63 : 0.42
  v.set(
    -Math.sin(sim.yaw) * Math.cos(sim.pitch),
    -Math.sin(sim.pitch),
    Math.cos(sim.yaw) * Math.cos(sim.pitch),
  )
  const duration = Math.min(0.966, 24 / Math.max(14, speed))
  for (let i = 0; i < 32; i++) {
    const r = seeds[355 + i]
    const f = (t * 1.193 + i / 32) % 1
    const dt = f * duration
    if (dt > age) continue
    p.copy(position).addScaledVector(v, dt * speed)
    p.x += f * r.dx * 0.683
    p.y += f * (r.d + 0.3) * 0.797
    p.z += f * r.dz * 0.504
    const size = (0.282 + 0.797 * f) * (0.726 + amount * 0.75)
    const alpha = amount * density * (1 - f)
    add(0, p.x, p.y, p.z, size, 0.31 * fade(f, 0, 0.24), alpha, r.a + dt * 0.47)
    if (i % 3 === 0 && section.lost)
      add(3, p.x, p.y, p.z, size * 0.383, 0.649, alpha, r.b, 0.056, v.x, v.y, v.z)
  }
}
function damageFX(add, s, air, t) {
  const d = s.damage
  const clock = s.elapsed + (s.crash?.time || 0)
  for (const h of d.hits) {
    const age = clock - h.elapsed
    if (age < 0 || age > 1.396) continue
    const kind = h.kind
    const splash = kind === 'water'
    const force = h.lost ? 23.2 : 14.8
    shower(add, h.point, age, h.lost ? 64 : 31, force, kind, h.velocity)
    const dust = fade(age, 0, 0.495)
    if (!splash && kind !== 'leaves') add(2, h.point.x, h.point.y, h.point.z, 2.4, 0.74, dust, 0)
    for (let i = 0; i < 6; i++) {
      const r = seeds[198 + i]
      const f = 1 - Math.exp(-4.37 * age)
      p.copy(h.point).addScaledVector(h.velocity, 0.063 * f)
      add(
        splash ? 1 : 8,
        p.x + r.dx * f,
        p.y + age * r.f * 3.86,
        p.z + r.dz * f,
        0.38 + f * r.c * 1.77,
        0,
        0.65 * fade(age, 0.137, 0.811),
        r.a,
      )
    }
  }
  if (d.left.level) trail(add, s, air, t, -1, d.left)
  if (d.right.level) trail(add, s, air, t, 1, d.right)
  if (d.body.level) trail(add, s, air, t, 0, d.body)
}

export function effects(air, u) {
  const scene = new T.Scene()
  const { add, submit } = particles(scene)
  const blast = u.uBlast.value,
    burn = u.uBurn.value
  const anchor = new T.Vector3(),
    center = new T.Vector3()
  function update(sim, camera, pieces) {
    const c = sim.crash
    blast.w = -1
    burn.w = 0
    if (!sim.damage.worst && !c) return false
    const t = c ? c.time : sim.elapsed
    if (sim.damage.worst) damageFX(add, sim, air, t)
    if (c?.struck) {
      const water = c.hit.kind === 'water'
      const force = 0.581 + c.energy * 0.644
      center.copy(c.hit.point)
      if (water) center.y = 0.04
      blast.set(center.x, center.y, center.z, t)
      burn.set(sim.x, sim.y, sim.z, water ? -1 : c.energy)
      if (!water && !c.violent) {
        burn.w = 0
        shower(add, center, t, 37, 11.43, 'terrain', c.incoming)
        for (let i = 0; i < 18; i++) {
          const r = seeds[38 + i],
            d = (1 - Math.exp(-t * 3.12)) * r.b * 4.18
          add(
            8,
            center.x + r.dx * d,
            center.y + t * r.d,
            center.z + r.dz * d,
            0.21 + d * 0.65,
            0,
            fade(t, 0.224, 1.788) * 0.694,
            r.a,
          )
        }
      } else if (water) {
        splash(add, center, t, force)
      } else {
        const flameAge = t - c.response.ignite
        burn.w = flameAge >= 0 ? c.energy : 0
        blast.w = flameAge >= 0 ? flameAge : -1
        shower(add, center, t, 148, 29.1 * force, c.hit.kind, c.incoming)
        hotPieces(add, pieces)
        for (let i = 0; i < 24; i++) {
          const r = seeds[i + 251]
          const radius = (1 - Math.exp(-3.3 * t)) * (3.28 + 6.151 * r.c) * force
          add(
            8,
            center.x + r.dx * radius,
            center.y + 0.57 + t * r.d,
            center.z + r.dz * radius,
            1.3 + radius * 0.225,
            0,
            (c.inFlight ? 0.194 : 0.397) * fade(t, 0.288, 1.491),
            r.a,
          )
        }
        anchor.set(sim.x, sim.y, sim.z)
        if (!c.water && flameAge >= 0) {
          anchor.y = Math.max(anchor.y, floorAt(sim, sim.x, sim.z) + 0.284)
          for (let i = 0; i < 48; i++) {
            const r = seeds[4 + i]
            const age = (t + r.c * 1.35) % 1.35
            const width = 1.5 + age * 2.7 * r.b
            const x = anchor.x + r.dx * width + 1.15 * age
            const z = anchor.z + r.dz * width
            const y = anchor.y + age * (1.747 + r.d * 5)
            add(
              3,
              x,
              y,
              z,
              0.082 + r.b * 0.104,
              0.89 - age * 0.33,
              0.88 * fade(age, 0.544, 1.35),
              r.a,
              0.168,
              1.2 + r.dx,
              3.54,
              r.dz,
            )
          }
          for (const [key, piece] of pieces) {
            if (
              !piece?.node.visible ||
              piece.dunked ||
              piece.age < 0.12 ||
              !(key.startsWith('Engine') || key === 'Wing' + (c.side > 0 ? 'R' : 'L'))
            )
              continue
            const p = piece.node.position
            flame(add, p, piece.age, force * 0.306, 0.657, 15)
            smokeColumn(add, p, piece.age, 0.47, force * 0.276, false, true)
          }
        }
        if (c.secondary) {
          const second = c.secondary,
            age = t - second.time
          if (second.water) {
            splash(add, second.point, age, force * 0.836, true)
            blast.set(second.point.x, 0, second.point.z, age)
            burn.w = -1
          } else {
            shower(add, second.point, age, 41, force * 18.6, 'terrain')
          }
        }
      }
    }
    return submit(camera, t, sim)
  }
  return { scene, update }
}
