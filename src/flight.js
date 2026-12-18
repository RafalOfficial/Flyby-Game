import points from './route.json' with { type: 'json' }
import { approachPlane, approachZone, approachGuidance, contact, roll, transfer } from './airfield.js'
import { DEG, clamp, mix, damp, wrap } from './math.js'
import { Vector3 } from 'three'
import { Recorder, breakUp, advanceCrash } from './crash.js'
import { contacts, pristine, floorAt, surfaceNormal } from './damage.js'
export { DEG, clamp, mix, damp, wrap }

// World units are metres, north is -Z. Positive heading, bank and rudder turn right.
export const step = 1 / 120
export const aircraft = [
  {
    id: 'kestrel',
    name: 'Kestrel 07',
    type: 'Sport racer',
    desc: 'Quick to bank, easy to level. A nimble single-seater for the mountain passes.',
    span: 10.2,
    eye: [0.91, 0.21],
    min: 14,
    max: 98,
    cruise: 57,
    scenic: 24.5,
    agility: 1,
    color: '#ff4818',
  },
  {
    id: 'vector',
    name: 'Vector F-12',
    type: 'Fighter jet',
    desc: 'Twin turbines, swept wings and fast controls. Ease off the throttle before tight turns.',
    span: 12.16,
    eye: [1.11, 2.85],
    min: 28,
    max: 178,
    cruise: 92,
    scenic: 55,
    agility: 1.37,
    color: '#748799',
  },
  {
    id: 'finch',
    name: 'Finch',
    type: 'Homebuilt',
    desc: 'An open framework of wood and wire. Slow flight gives you time to line up each gate.',
    span: 10.5,
    eye: [0.6, 0.75],
    min: 10,
    max: 72,
    cruise: 44,
    scenic: 22.2,
    agility: 0.86,
    color: '#1eaa8e',
  },
  {
    id: 'moth',
    name: 'Moth 28',
    type: 'Biplane',
    desc: 'An open cockpit, nine cylinders and two fabric wings. Turns tightly at low speed.',
    span: 9.7,
    eye: [0.924, 0.56],
    min: 13,
    max: 88,
    cruise: 51,
    scenic: 24,
    agility: 1.08,
    color: '#efb021',
  },
  {
    id: 'marlin',
    name: 'Marlin 04',
    type: 'Floatplane',
    desc: 'Two engines and a pair of floats. Its broad wings roll slowly and hold a steady line.',
    span: 15.4,
    eye: [0.84, 2.32],
    min: 16,
    max: 104,
    cruise: 61,
    scenic: 26.4,
    agility: 0.77,
    color: '#2878df',
  },
]
export const regions = [
  [0, 'Azure Strait'],
  [8, 'Cypress Vale'],
  [16, 'The Switchbacks'],
  [23, 'Crown Pass'],
  [33, 'Pine Gorge'],
  [46, 'Sunset Keys'],
  [55, 'Cape Solara'],
]
export const regionAt = (index) => regions.findLast(([n]) => index >= n)[1]
export const gates = points.map(([x, north, y], i) => {
  const [ax, an, ay] = points[Math.max(0, i - 1)],
    [bx, bn, by] = points[Math.min(i + 1, points.length - 1)]
  const len = Math.hypot(bx - ax, bn - an, by - ay)
  return {
    x,
    y,
    z: -north,
    nx: (bx - ax) / len,
    ny: (by - ay) / len,
    nz: -(bn - an) / len,
    radius: i === 1 ? 45 : i === 60 ? 54 : i < 8 ? 49 : i < 16 ? 45 : i < 35 ? 43 : i < 48 ? 41 : 40,
  }
})
export const total = gates.length - 1
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
export const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
export const climbAngle = (a, b) => Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))
export const courseLength = gates.slice(1).reduce((d, g, i) => d + distance(gates[i], g), 0)

// Cubic flight line. Matching tangents on both sides of a ring let the pilot
// lead a turn without steering back towards the ring at the last instant.
const paths = gates.slice(1).map((b, i) => {
  const a = gates[i],
    len = distance(a, b)
  const axis = (k, n) => {
    const da = a[n] * len,
      db = b[n] * len,
      change = b[k] - a[k]
    return [a[k], da, 3 * change - 2 * da - db, da + db - 2 * change]
  }
  return { x: axis('x', 'nx'), y: axis('y', 'ny'), z: axis('z', 'nz'), len }
})
const cubic = (v, t) => v[0] + t * (v[1] + t * (v[2] + t * v[3]))
const slope = (v, t) => v[1] + t * (2 * v[2] + 3 * t * v[3])
export function leadPoint(plane, i, lead, target) {
  let path = paths[i]
  const a = gates[i],
    b = gates[i + 1]
  let t =
    ((plane.x - a.x) * (b.x - a.x) + (plane.y - a.y) * (b.y - a.y) + (plane.z - a.z) * (b.z - a.z)) /
    path.len ** 2
  t = clamp(t, 0, 1)
  for (let k = 0; k < 2; k++) {
    const dx = slope(path.x, t),
      dy = slope(path.y, t),
      dz = slope(path.z, t)
    const error =
      (plane.x - cubic(path.x, t)) * dx +
      (plane.y - cubic(path.y, t)) * dy +
      (plane.z - cubic(path.z, t)) * dz
    t = clamp(t + error / (dx * dx + dy * dy + dz * dz), 0, 1)
  }
  t += lead / path.len
  if (t > 1 && i + 1 < paths.length) {
    t = ((t - 1) * path.len) / paths[i + 1].len
    path = paths[i + 1]
  } else if (t < 0 && i > 0) {
    t = 1 + (t * path.len) / paths[i - 1].len
    path = paths[i - 1]
  }
  target.x = cubic(path.x, t)
  target.y = cubic(path.y, t)
  target.z = cubic(path.z, t)
  return target
}

export function intersectGate(g, x, y, z, X, Y, Z) {
  // Swept segment versus a finite disk. A fast pass between two frames counts.
  const a = (x - g.x) * g.nx + (y - g.y) * g.ny + (z - g.z) * g.nz
  const b = (X - g.x) * g.nx + (Y - g.y) * g.ny + (Z - g.z) * g.nz
  if (a * b > 0 || a === b) return Infinity
  const t = a / (a - b)
  return Math.hypot(mix(x, X, t) - g.x, mix(y, Y, t) - g.y, mix(z, Z, t) - g.z) / g.radius
}

export const neutral = Object.freeze({ bank: 0, pitch: 0, yaw: 0, thrust: 0 })
const lever = (plane, speed) => (speed - plane.min) / (plane.max - plane.min)

export class Flight {
  constructor(ground = () => 0, report = () => {}) {
    this.ground = ground
    this.report = report
    this.plane = aircraft[0]
    this.auto = false
    this.scenic = false
    this.trim = false
    this.aim = {}
    this.recorder = new Recorder()
    this.reset()
  }
  reset(index = 0, free = false, landing = false) {
    index = clamp(Math.trunc(index) || 0, 0, total - 1)
    this.landing = landing
    this.free = free || landing
    this.index = index
    this.startIndex = index
    this.direction = 1
    this.finished = false
    this.elapsed = 0
    this.travel = 0
    this.retries = 0
    this.centres = 0
    this.assisted = this.auto
    this.bestEligible = index === 0 && !this.auto && !free
    this.spawn()
  }
  spawn() {
    this.crash = null
    this.damage = pristine()
    this.recorder.clear()
    const here = gates[this.index],
      target = gates[this.index + this.direction] || gates[0]
    this.x = here.x
    this.y = here.y
    this.z = here.z
    this.yaw = bearing(here, target)
    this.pitch = climbAngle(here, target)
    if (this.landing) approachPlane(this)
    this.onGround = false
    this.bank = this.rollRate = this.pitchRate = this.slip = this.recovery = this.stall = 0
    this.trimBank = 0
    this.trimPitch = this.pitch
    this.speed = this.landing ? this.plane.scenic : this.cruise
    this.throttle = lever(this.plane, this.speed)
    this.rejoin = 0
    this.seekTime = 0
    this.missed = false
    this.closest = Infinity
    this.low = this.danger = false
    this.clearance = this.y - this.ground(this.x, this.z)
    this.lastDistance = distance(this, target)
  }
  setPlane(plane) {
    if (this.plane === plane || this.crash) return
    const previous = this.plane
    this.plane = plane
    this.recorder.clear()
    this.damage = pristine()
    if (this.elapsed > 0) this.bestEligible = false
    if (this.onGround || this.landing) {
      transfer(this, previous)
      return
    }
    this.speed = this.cruise
    this.throttle = lever(plane, this.speed)
  }
  get cruise() {
    return this.scenic ? this.plane.scenic : this.plane.cruise
  }
  setScenic(enabled) {
    this.scenic = enabled
    if (this.landing || this.onGround) return
    this.throttle = lever(this.plane, this.cruise)
    if (!this.elapsed) this.speed = this.cruise
  }
  setAuto(enabled) {
    if (this.crash || (this.onGround && enabled)) return
    this.auto = enabled
    this.trimPitch = this.pitch
    this.trimBank = this.bank
    this.rejoin = 0
    this.seekTime = 0
    if (enabled && this.elapsed > 0) {
      this.assisted = true
      this.bestEligible = false
    }
  }
  level() {
    this.trimPitch = this.trimBank = 0
  }
  explore() {
    // Drop timing and gate scoring in place. In particular, keep the speed,
    // heading and residual bank from a manual pass through the finish ring.
    this.setAuto(false)
    if (this.index === total) this.direction = -1
    this.free = true
    this.landing = this.finished = this.assisted = this.missed = this.bestEligible = false
    this.startIndex = this.index
    // Keep wear when leaving a rally without resetting the damage clock.
    for (const event of this.damage.hits) event.elapsed -= this.elapsed
    this.recorder.clear()
    this.elapsed = this.travel = this.retries = this.centres = 0
    this.closest = Infinity
  }
  destroy(hit) {
    if (!this.finished && !this.recovery) breakUp(this, hit)
  }
  returnToFlight() {
    this.spawn()
    this.report('spawn')
  }
  recover(cause = 'reset') {
    if (this.crash && cause === 'reset') {
      this.returnToFlight()
      return
    }
    if (this.finished || this.recovery > 0) return
    if (!['reset', 'boundary', 'rejoin'].includes(cause)) {
      const height = floorAt(this, this.x, this.z)
      const obstacle = cause === 'obstacle'
      const normal = obstacle
        ? new Vector3(-Math.sin(this.yaw), 0, Math.cos(this.yaw))
        : surfaceNormal(this, this.x, this.z)
      this.destroy({
        kind: obstacle ? 'structure' : height === 0 ? 'water' : 'terrain',
        part: 'hull',
        point: new Vector3(this.x, obstacle ? this.y : height, this.z),
        normal,
      })
      return
    }
    this.retries++
    this.recovery = cause === 'reset' ? 0.61 : 1.45
    this.bestEligible = false
    this.report('recover', cause)
  }
  guidance() {
    const f = this.plane
    const lead = clamp(this.speed * 2.38, 46, 132)
    const segment = this.direction === 1 ? this.index : this.index - 1
    const target = leadPoint(this, segment, lead * this.direction, this.aim)
    const gate = gates[this.index + this.direction]
    // Fly cleanly between the finish pylons before beginning the return turn.
    // At some cruise speeds a half-circle from the line ends on a pylon.
    const finish = gates[total]
    if (
      this.index === total &&
      this.z > finish.z - 112 &&
      Math.abs(this.x - finish.x) < 52 &&
      Math.cos(this.yaw) > 0.6
    ) {
      target.x = finish.x
      target.y = finish.y + 18
      target.z = finish.z - 220
    }
    const along =
      this.direction *
      (gate.nx * (this.x - gate.x) + gate.ny * (this.y - gate.y) + gate.nz * (this.z - gate.z))
    // After an overshoot the normal look-ahead point is *past* the gate.
    // Fly back up the approach first, leaving room to reverse the bank.
    if (along > 0 && !this.rejoin) this.rejoin = clamp(lead * 2.74, 175, 351)
    if (this.rejoin > 0) {
      const start = gates[this.index]
      const t = 1 - this.rejoin / paths[segment].len
      target.x = mix(start.x, gate.x, t)
      target.y = mix(start.y, gate.y, t)
      target.z = mix(start.z, gate.z, t)
      if (along < -this.rejoin * 0.81 || distance(this, target) < lead * 0.57) this.rejoin = 0
    }
    let error = wrap(bearing(this, target) - this.yaw)
    if (Math.abs(error) > 2.94 && Math.abs(this.bank) > 0.11) error = Math.sign(this.bank) * Math.abs(error)
    const turn = clamp(((2 * this.speed) / lead) * clamp(error, -1.26, 1.26), -0.71, 0.71)
    const bank = clamp(Math.atan((turn * this.speed) / this.gravity), -1.11, 1.11)
    let up = clamp(climbAngle(this, target) + 0.026 * (1 - Math.cos(bank)), -0.64, 0.64)
    if (this.rejoin > 0 || this.seekTime > 32 || Math.abs(error) > 1.1) {
      const look = this.speed * 2.2
      const h = this.ground(this.x + Math.sin(this.yaw) * look, this.z - Math.cos(this.yaw) * look)
      up = Math.max(up, clamp(Math.atan2(h + 52 - this.y, look), -0.51, 0.63))
    }
    // Shed energy for an off-route reversal. Open the throttle again as
    // soon as the target comes back under the nose.
    const speed = this.rejoin || Math.abs(error) > 0.97 ? f.scenic : this.cruise
    return { bank, pitch: up, yaw: clamp(0.125 * error, -0.36, 0.36), throttle: lever(f, speed) }
  }
  get gravity() {
    // Coordinated-turn authority. Increase the available load with airspeed
    // so the controls can still follow the switchbacks at rally power.
    const jet = this.plane.id === 'vector'
    return clamp(this.speed * (jet ? 0.373 : 0.324), jet ? 18.7 : 9.81, jet ? 54 : 31)
  }
  advance(dt, control = neutral) {
    if (this.finished) return
    if (this.crash) {
      advanceCrash(this, dt)
      return
    }
    if (this.recovery > 0) {
      this.recovery -= dt
      if (this.recovery <= 0) this.returnToFlight()
      return
    }
    const f = this.plane
    const prior = this.recorder.record(this)
    const wasX = this.x,
      wasY = this.y,
      wasZ = this.z
    const { agility } = f
    this.elapsed += dt
    if (this.onGround) {
      roll(this, dt, control)
      if (!this.recovery) contacts(this, prior, dt, true)
      return
    }
    let cmd
    if (this.auto) {
      this.seekTime += dt
      if (this.seekTime > (this.landing ? 99 : 64)) {
        this.recover('rejoin')
        return
      }
      this.assisted = true
      this.bestEligible = false
      cmd = this.landing ? approachGuidance(this) : this.guidance()
      this.throttle = damp(this.throttle, cmd.throttle, 2.4, dt)
    } else {
      this.throttle = clamp(this.throttle + control.thrust * dt * 0.36, 0, 1)
      if (this.trim) {
        this.trimBank = clamp(this.trimBank + control.bank * dt * 1.62 * agility, -1.19, 1.19)
        this.trimPitch = clamp(this.trimPitch + control.pitch * dt * 0.61 * agility, -0.78, 0.74)
        cmd = { bank: this.trimBank + control.yaw * 0.14, pitch: this.trimPitch, yaw: control.yaw }
      } else if (this.landing)
        cmd = {
          bank: control.bank * 0.44 + control.yaw * 0.09,
          pitch: control.pitch * 0.208,
          yaw: control.yaw * 0.49,
        }
      else {
        // At jet speeds a half-second key press covers almost 90 m.
        // Keep rudder and pitch precise, and reserve a few degrees of
        // extra bank for deliberate, coordinated turns at full power.
        const fast = f.id === 'vector' ? clamp((this.speed - f.cruise) / (f.max - f.cruise), 0, 1) : 0
        cmd = {
          bank: control.bank * 1.16 * (1 + 0.062 * fast) + control.yaw * 0.19 * (1 - 0.32 * fast),
          pitch: control.pitch * 0.68 * (1 - 0.3 * fast),
          yaw: control.yaw * (1 - 0.32 * fast),
        }
      }
    }
    // Thrust, bank-induced drag, energy lost to climbing and gained in a dive.
    const { bias, worst, body, left, right } = this.damage
    const loss = left.lost || right.lost
    const deficit = left.level + right.level
    const trim = mix(f.min, f.max, this.throttle) * (1 - 0.185 * body.level - 0.055 * deficit)
    const drag =
      ((1 - Math.cos(this.bank)) * 0.045 + 0.058 * deficit + 0.036 * body.level + (loss ? 0.054 : 0)) *
      this.speed
    const engine = (trim - this.speed) * 0.49
    const speed = this.speed + dt * (engine - drag - 5.7 * Math.sin(this.pitch))
    this.speed = clamp(speed, f.min * 0.72, f.max * 1.13)
    const load = Math.sqrt(1 / Math.max(0.32, Math.cos(this.bank)))
    const stallSpeed = f.min * (1.11 + 0.258 * (load - 1) + 0.224 * deficit + (loss ? 0.224 : 0))
    this.stall = clamp((stallSpeed - this.speed) / (f.min * 0.36), 0, 1)
    const authority = agility * (1 - 0.63 * this.stall) * (1 - 0.18 * worst - (loss ? 0.17 : 0))
    // Critically damped servos avoid instantaneous changes of attitude on key release.
    const r = 6.9 * authority,
      p = 4.64 * authority
    // The low-lift side drops. Counter-bank, opposite rudder and some back
    // pressure can still hold a line, with little margin after a separation.
    const onset = loss ? clamp((left.lost ? left : right).age / 0.825, 0, 1) : 1
    const asymmetry = bias * (loss ? 0.33 + 0.67 * onset : 1)
    const flutter = Math.sin(this.elapsed * 24.3) * worst ** 2
    const newBank = clamp(
      cmd.bank * (1 - deficit * 0.156) + asymmetry * (loss ? 0.871 : 0.54) + 0.041 * flutter,
      -1.31,
      1.31,
    )
    const sink = deficit * 0.054 + (loss ? 0.136 * onset : 0) + body.level * 0.043
    const newPitch = clamp(
      cmd.pitch - 0.77 * this.stall - 0.026 * (1 - Math.cos(this.bank)) - sink + 0.012 * flutter,
      -0.84,
      0.77,
    )
    this.rollRate += ((newBank - this.bank) * r * r - 1.96 * r * this.rollRate) * dt
    this.pitchRate += ((newPitch - this.pitch) * p * p - 2 * p * this.pitchRate) * dt
    this.bank += clamp(this.rollRate, -2.36, 2.36) * dt
    this.pitch += clamp(this.pitchRate, -0.84, 0.84) * dt
    this.slip = damp(this.slip, cmd.yaw + asymmetry * 0.325, 5.9 * authority, dt)
    const yawRate = (this.gravity * Math.tan(this.bank)) / this.speed + this.slip * 0.369 * authority
    this.yaw = wrap(this.yaw + clamp(yawRate, -1.04, 1.04) * dt)
    const ds = this.speed * dt,
      hor = ds * Math.cos(this.pitch)
    this.x += Math.sin(this.yaw) * hor
    this.z -= Math.cos(this.yaw) * hor
    this.y += Math.sin(this.pitch) * ds
    this.travel += ds
    this.clearance = this.y - this.ground(this.x, this.z)
    const look = this.speed * 2.35
    this.low =
      this.clearance < 35 ||
      this.y +
        look * Math.sin(this.pitch) -
        this.ground(this.x + look * Math.sin(this.yaw), this.z - look * Math.cos(this.yaw)) <
        21
    const landingSurface = this.free && contact(this)
    if (this.onGround || this.recovery) return
    if (this.free && approachZone(this)) this.low = false
    this.danger =
      this.low &&
      !landingSurface &&
      (this.clearance < 8 ||
        this.y +
          look * 0.536 * Math.sin(this.pitch) -
          this.ground(
            this.x + look * 0.536 * Math.sin(this.yaw),
            this.z - look * 0.536 * Math.cos(this.yaw),
          ) <
          9)
    contacts(this, prior, dt, landingSurface)
    if (this.recovery) return
    if (this.y > 3600 || Math.abs(this.x) > 10500 || this.z > 6500 || this.z < -26900) {
      this.recover('boundary')
      return
    }
    if (this.landing) return
    const gate = gates[this.index + this.direction]
    const d = distance(this, gate)
    const offset = intersectGate(gate, wasX, wasY, wasZ, this.x, this.y, this.z)
    if (!this.free && offset <= 1) {
      this.index++
      this.seekTime = this.rejoin = 0
      const centred = offset < 0.28
      if (centred) this.centres++
      this.report('gate', { centred, offset })
      if (this.index === total) {
        this.finished = true
        this.report('finish')
      }
      this.missed = false
      this.closest = Infinity
    } else if (this.free) {
      if (offset <= 1 || (!this.auto && d < Math.max(58, this.speed * 1.35))) {
        this.index += this.direction
        this.seekTime = this.rejoin = 0
        if (this.index === total || this.index === 0) this.direction *= -1
      }
    } else {
      this.closest = Math.min(this.closest, d)
      this.missed =
        d > this.closest + 40 && this.closest < 310 && Math.abs(wrap(bearing(this, gate) - this.yaw)) > 1.17
    }
    this.lastDistance = d
  }
}
