import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import {
  Flight,
  step,
  aircraft,
  gates,
  total,
  neutral,
  courseLength,
  intersectGate,
  bearing,
  climbAngle,
  DEG,
  wrap,
  distance,
  regions,
} from '../src/flight.js'
import { decodeHeight } from '../src/elevation.js'
import { scenery } from '../src/scenery.js'
import { forest } from '../src/forest.js'
import { floorAt } from '../src/damage.js'
import { cinema } from '../src/cinema.js'
import { axis, surface, gearHeight } from '../src/airfield.js'

const map = decodeHeight(gunzipSync(readFileSync('public/islands.bin')))
const { collision } = scenery(new Scene(), {}, map)
function craft(type = aircraft[0], index = 0, free = false, report) {
  const sim = new Flight(map.ground, report)
  sim.collision = collision
  sim.setPlane(type)
  sim.reset(index, free)
  return sim
}
function fly(sim, duration, cmd = neutral, until = () => false) {
  const controls = { ...neutral, ...cmd }
  for (let i = 0; i < Math.round(duration / step) && !sim.finished && !until(); i++)
    sim.advance(step, controls)
}

test('the 20 mile course has 60 normalized gates with clear centres', () => {
  assert.equal(total, 60)
  assert.ok(Math.abs(courseLength / 1609.344 - 20) < 0.1)
  for (const g of gates) {
    assert.ok(Math.abs(Math.hypot(g.nx, g.ny, g.nz) - 1) < 1e-10)
    assert.ok(g.y - g.radius > map.ground(g.x, g.z) + 12)
    assert.equal(collision(g.x, g.y, g.z), false)
  }
  for (const [i] of regions) assert.ok(gates[i + 1])
})
test('rings clear terrain and solid scenery across the full opening, including banked approaches', () => {
  const point = new Vector3()
  const trees = forest(new Scene(), {}, map, null, collision)
  // Cover the Vector's long nose as well as the Marlin's span.
  const radius = 8.5
  for (const g of gates.slice(1)) {
    const normal = new Vector3(g.nx, g.ny, g.nz)
    const right = new Vector3().crossVectors(normal, new Vector3(0, 1, 0)).normalize()
    const up = new Vector3().crossVectors(right, normal)
    for (let j = 0; j < 96; j++)
      for (let f = 1; f <= 24; f++) {
        const t = (2 * Math.PI * j) / 96
        const r = (g.radius * f) / 24
        point
          .copy(g)
          .addScaledVector(right, Math.cos(t) * r)
          .addScaledVector(up, Math.sin(t) * r)
        const { x, y, z } = point
        assert.ok(y - map.ground(x, z) >= 32)
        assert.equal(collision(x, y, z, radius), false)
        assert.ok(!trees.near(x, z) || !trees.probe(x, y, z, radius))
      }
  }
})
test('swept disk counts crossings in both directions, excludes outside and parallel passes', () => {
  const g = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: -1, radius: 36 }
  assert.equal(intersectGate(g, 0, 0, 95, 0, 0, -94), 0)
  assert.equal(intersectGate(g, 0, 18, -15, 0, 18, 21), 0.5)
  assert.ok(intersectGate(g, 37, 0, -7, 37, 0, 7) > 1)
  assert.ok(intersectGate(g, 0, 0, -7, 0, 0, -1) > 1)
  assert.equal(intersectGate(g, 0, 0, 0, 0, 0, 0), Infinity)
})

for (const type of aircraft) {
  test(`${type.name} clears all sixty gates in order with no recovery`, () => {
    const centres = []
    const sim = craft(type, 0, false, (event, data) => {
      if (event === 'gate') centres.push([sim.index, data.offset])
    })
    sim.setAuto(true)
    fly(sim, 1650)
    assert.equal(sim.finished, true)
    assert.equal(sim.index, total)
    assert.equal(sim.retries, 0)
    assert.equal(sim.centres, total)
    assert.equal(sim.bestEligible, false)
    assert.equal(sim.assisted, true)
    assert.deepEqual(
      centres.map((c) => c[0]),
      Array.from({ length: 60 }, (_, i) => i + 1),
    )
    assert.ok(centres.every((c) => c[1] < 0.28))
    assert.ok(sim.elapsed > courseLength / type.max && sim.elapsed < 820)
    const time = sim.elapsed
    sim.advance(step)
    assert.equal(sim.elapsed, time)
  })
  test(`${type.name} still offers the relaxed sightseeing pace`, () => {
    const sim = craft(type)
    sim.setScenic(true)
    assert.equal(sim.speed, type.scenic)
    sim.setAuto(true)
    fly(sim, 1650)
    assert.equal(sim.centres, total)
    assert.equal(sim.retries, 0)
    if (type.id !== 'vector') assert.ok(sim.elapsed >= 1200 && sim.elapsed < 1500)
  })
  test(`${type.name} flies both ways in free flight without hitting the finish pylons`, () => {
    const sim = craft(type, 0, true)
    sim.setAuto(true)
    let visited = 0,
      last = 0
    for (let i = 0; i < 3420 / step && visited < 120; i++) {
      sim.advance(step)
      if (sim.index !== last) {
        last = sim.index
        visited++
      }
    }
    assert.equal(visited, 120)
    assert.equal(sim.retries, 0)
    assert.ok(!sim.finished)
    assert.equal(sim.index, 0)
  })
  test(`${type.name} reacquires the next gate from 100 off-course positions`, () => {
    for (let i = 0; i < total; i += 3)
      for (const [x, y, turn, over] of [
        [74, 30, 25, 0],
        [-128, 7, -90, 0],
        [44, 28, 165, 0],
        [9, 70, 99, 41],
        [-28, 0, 15, 200],
      ]) {
        const sim = craft(type, i)
        sim.yaw += turn * DEG
        if (over) {
          const g = gates[i + 1]
          sim.x = g.x + g.nx * over
          sim.z = g.z + g.nz * over
          sim.y = g.y
        }
        sim.y += y
        sim.x += x
        sim.setAuto(true)
        fly(sim, 45, neutral, () => sim.index > i)
        assert.equal(sim.index, i + 1, `failed at ${i}, yaw offset ${turn}`)
        assert.equal(sim.retries, 0)
      }
  })
}
// A synthetic keyboard pilot uses only the next visible goal, with a choice
// of full left, neutral or full right on each axis twice per second. It has
// no access to the autopilot's curve, target look-ahead or analogue commands.
for (const plane of aircraft)
  for (const thrust of [0, 1]) {
    test(`${plane.name} can complete the route using half-second keys at ${thrust ? 'full power' : 'cruise'}`, () => {
      const sim = craft(plane)
      while (!sim.finished && !sim.missed && !sim.retries && sim.elapsed < 1800) {
        const gate = gates[sim.index + 1]
        const drift = sim.bank * (0.28 / plane.agility) + (sim.rollRate * 0.02) / plane.agility ** 2
        const turn = wrap(bearing(sim, gate) - sim.yaw) - 0.075 * sim.slip - (sim.gravity / sim.speed) * drift
        const nose = climbAngle(sim, gate) - sim.pitch * 0.76
        fly(sim, 0.5, {
          thrust,
          pitch: Math.abs(nose) > 0.036 ? Math.sign(nose) : 0,
          bank: Math.abs(turn) > 0.29 ? Math.sign(turn) : 0,
          yaw: Math.abs(turn) < 0.29 && Math.abs(turn) > 0.04 ? Math.sign(turn) : 0,
        })
      }
      assert.equal(sim.index, total)
      assert.equal(sim.assisted, false)
      if (thrust) assert.ok(sim.elapsed < (courseLength / plane.max) * 1.21)
      assert.equal(sim.retries, 0)
      assert.equal(sim.bestEligible, true)
    })
  }

test('roll, pitch, rudder and throttle respond progressively and remain bounded', () => {
  for (const key of ['pitch', 'bank', 'yaw', 'thrust'])
    for (const sign of [-1, 1]) {
      const sim = craft()
      const oldLever = sim.throttle
      sim.advance(step, { ...neutral, [key]: sign })
      assert.ok(Math.abs(sim.pitch) < 0.01 && Math.abs(sim.bank) < 0.01)
      fly(sim, 0.83, { [key]: sign })
      if (key === 'thrust') assert.ok((sim.throttle - oldLever) * sign > 0.21)
      else assert.ok(sim[key] * sign > 0.16, `${key} did not respond`)
      fly(sim, 2)
      if (key === 'bank') assert.ok(Math.abs(sim.bank) < 0.01)
      if (key === 'pitch') assert.ok(Math.abs(sim.pitch) < 0.01)
      assert.ok(sim.throttle >= 0 && sim.throttle <= 1)
      assert.ok(Math.abs(wrap(sim.yaw)) <= Math.PI)
    }
})
test('manual flight can pass a gate and recover to it after a dive', () => {
  const sim = craft()
  fly(sim, 14)
  assert.equal(sim.index, 1)
  assert.ok(sim.bestEligible)
  fly(sim, 25, { pitch: -1 }, () => sim.recovery > 0)
  assert.ok(sim.recovery > 0)
  assert.equal(sim.retries, 1)
  assert.ok(sim.crash)
  fly(sim, 5.1, neutral, () => !sim.recovery)
  assert.ok(distance(sim, gates[1]) < 0.001)
  assert.equal(sim.index, 1)
  assert.equal(sim.bestEligible, false)
})
test('pause-time airframe swaps retain the current position and gate', () => {
  const sim = craft()
  fly(sim, 10)
  const { x, y, z, elapsed } = sim
  for (const type of aircraft) {
    sim.setPlane(type)
    assert.equal(sim.index, 1)
    assert.equal(sim.elapsed, elapsed)
    assert.equal(distance(sim, { x, y, z }), 0)
    assert.equal(sim.speed, type.cruise)
  }
  assert.ok(!sim.bestEligible)
})
test('a bridge deck blocks flight but leaves the channel underneath open', () => {
  assert.ok(collision(83, 54, -1160))
  assert.ok(collision(445, 129, -1177))
  assert.ok(!collision(83, 26, -1160))
  assert.ok(!collision(83, 160, -1160))
})

// Fixed approaches to real landmarks and tree instances on Solara Coast.
// One of the hillside runs crosses the roofs of the village after impact.
const replays = [
  ['shoreline tree', 'tree', 0, 0, { x: 704.01, y: 10.18, z: -350.91 }],
  ['hillside tree', 'tree', 0, 0, { x: 660.29, y: 65.87, z: -458.32 }],
  ['grove', 'tree', 0, 0, { x: 494.51, y: 13.24, z: -723.54 }],
  ['bridge tower', 'structure', 1, 0, { x: 450, y: 145, z: -1064 }],
  ['sailboat', 'boat', 0, 0, { x: 66, y: 9, z: -90 }],
  ['strait', 'water', 1, 0, {}, -1],
  ['runway', 'terrain', 0, 0, { x: -1125, y: 62, z: -20448 }, -1],
  ['alpine climb', 'terrain', 0, 22, {}, -1],
  ['gorge', 'terrain', 1, 35, {}, -1],
]
for (const [location, kind, plane, index, position, pitch = 0] of replays) {
  test('replay keeps the wreck in sight at the ' + location, () => {
    const trees = forest(new Scene(), {}, map, null, collision)
    for (const aspect of [16 / 9, 390 / 844]) {
      for (const calm of [false, true]) {
        const events = []
        const sim = craft(aircraft[plane], index, false, (event) => events.push(event))
        Object.assign(sim, position, { trees })
        fly(sim, 13, { pitch }, () => !!sim.crash)
        const c = sim.crash
        assert.equal(c?.hit.kind, kind)
        const view = new PerspectiveCamera(54, aspect, 0.35, 15000)
        const rig = { view, calm }
        const p = new Vector3(),
          centre = new Vector3()
        for (let frame = 0; frame < 100; frame++) {
          cinema(rig, sim)
          if (frame === 0) {
            assert.equal(c.age, 0)
            assert.equal(c.plume.length, 1)
            assert.equal(events.at(-1), 'crash')
            assert.ok(c.v.equals(c.incoming))
            assert.ok(!c.struck && !c.secondary)
          }
          centre.set(sim.x, Math.max(sim.y, floorAt(sim, sim.x, sim.z) + 1), sim.z)
          p.copy(centre).project(view)
          assert.ok(Math.abs(p.x) < 0.73 && Math.abs(p.y) < 0.8 && Math.abs(p.z) < 1)
          for (let i = 0; i < 18; i++) {
            p.copy(view.position).lerp(centre, i / 20)
            assert.ok(p.y >= floorAt(sim, p.x, p.z))
            assert.ok(!collision(p.x, p.y, p.z, 0.08))
          }
          fly(sim, 0.05)
        }
        assert.equal(events.filter((e) => e === 'impact').length, 1)
        assert.equal(events.at(-1), 'spawn')
        assert.equal(sim.crash, null)
        assert.equal(sim.retries, 1)
      }
    }
  })
}
test('recovery cannot skip a gate or credit an unflown section', () => {
  const sim = craft(aircraft[1], 23)
  sim.x += 150
  fly(sim, 3)
  assert.equal(sim.index, 23)
  sim.recover()
  sim.recover()
  assert.equal(sim.retries, 1)
  fly(sim, 0.65)
  assert.equal(sim.index, 23)
  assert.ok(distance(sim, gates[23]) < 5)
  assert.ok(!sim.bestEligible)
})
test('autopilot engagement or partial starts cannot set clean time records', () => {
  const sim = craft()
  sim.setAuto(true)
  fly(sim, 2)
  sim.setAuto(false)
  assert.ok(!sim.bestEligible)
  sim.reset(33)
  assert.ok(!sim.bestEligible)
  sim.reset()
  assert.ok(sim.bestEligible)
  assert.equal(sim.retries, 0)
})

for (const type of aircraft) {
  test(`${type.name} aligns, flares, stops and takes off again`, () => {
    const reports = []
    const sim = craft(type, 0, true, (key, data) => reports.push([key, data]))
    sim.reset(total - 1, true, true)
    sim.setAuto(true)
    fly(sim, 83)
    assert.equal(sim.retries, 0, JSON.stringify(reports))
    assert.ok(sim.onGround)
    assert.equal(sim.speed, 0)
    assert.equal(sim.auto, false)
    const [event, result] = reports[0]
    assert.equal(event, 'landed')
    assert.ok(result.sink < 2)
    assert.equal(result.water, type.id === 'marlin')
    fly(sim, 6, { thrust: 1, pitch: 1 })
    assert.equal(sim.retries, 0)
    assert.equal(sim.landing, false)
    assert.equal(sim.onGround, false)
    assert.ok(sim.y > 18)
    assert.equal(reports.at(-1)[0], 'lift')
  })
}

test('holding attitude preserves bank and pitch until level command', () => {
  const sim = craft()
  sim.trim = true
  fly(sim, 0.25, { bank: 0.5, pitch: 0.6 })
  fly(sim, 1.9)
  assert.ok(sim.bank > 0.19)
  assert.ok(sim.pitch > 0.08)
  sim.level()
  fly(sim, 2)
  assert.ok(Math.abs(sim.bank) < 0.01)
  assert.ok(Math.abs(sim.pitch) < 0.01)
})

test('practice crashes do not advance a saved course or end the session', () => {
  const sim = craft()
  sim.reset(59, true, true)
  fly(sim, 18, { pitch: -1 })
  assert.ok(sim.retries >= 1)
  assert.equal(sim.index, 59)
  assert.ok(!sim.finished)
})

test('manual throttle above the stall threshold restores lift', () => {
  const sim = craft()
  fly(sim, 10, { thrust: -1 })
  assert.ok(sim.stall > 0)
  assert.ok(sim.pitch < -0.03)
  fly(sim, 4, { thrust: 1 })
  assert.equal(sim.stall, 0)
  assert.ok(sim.speed > 25)
})

test('leaving a rally for free flight retains the live aircraft state', () => {
  const sim = craft(aircraft[1], 5)
  fly(sim, 1.3, { bank: 0.27, thrust: 0.38, pitch: 0.16 })
  const where = () => [sim.x, sim.y, sim.z, sim.yaw, sim.pitch, sim.bank, sim.speed, sim.throttle]
  const before = where()
  sim.explore()
  assert.deepEqual(where(), before)
  assert.ok(sim.free && !sim.landing && !sim.finished && !sim.auto)
  assert.equal(sim.elapsed, 0)
  assert.equal(sim.travel, 0)
  assert.equal(sim.bestEligible, false)
})

test('continuing from the finish can immediately fly the return leg', () => {
  const sim = craft(aircraft[0], 59)
  sim.setAuto(true)
  fly(sim, 60)
  assert.ok(sim.finished)
  sim.explore()
  assert.equal(sim.direction, -1)
  sim.setAuto(true)
  fly(sim, 110)
  assert.ok(sim.index < total)
  assert.equal(sim.retries, 0)
})

test('changing aircraft every four seconds preserves the course and checkpoint order', () => {
  const sim = craft()
  let switches = 0
  sim.setAuto(true)
  while (!sim.finished && sim.elapsed < 1800 && sim.retries === 0) {
    fly(sim, 4)
    if (!sim.finished) sim.setPlane(aircraft[++switches % aircraft.length])
  }
  assert.equal(sim.index, total)
  assert.equal(sim.centres, total)
  assert.equal(sim.retries, 0)
  assert.ok(switches > 120)
})
test('swapping on final or after stopping keeps distance and surface clearance', () => {
  const agl = (sim) => sim.y - surface(sim.plane) - gearHeight(sim.plane)
  for (const from of aircraft)
    for (const to of aircraft) {
      if (from === to) continue
      for (const altitude of [38, 8, 2]) {
        const sim = craft(from)
        sim.reset(total - 1, true, true)
        sim.setAuto(true)
        fly(sim, 90, neutral, () => agl(sim) < altitude)
        const before = agl(sim),
          z = sim.z
        assert.ok(before > 0 && before < altitude)
        sim.setPlane(to)
        assert.ok(Math.abs(agl(sim) - before) < 1e-5)
        assert.ok(Math.abs(sim.x - axis(to)) < 0.1)
        assert.equal(sim.z, z)
        fly(sim, 95)
        assert.equal(sim.retries, 0, from.id + ' to ' + to.id + ' at ' + altitude)
        assert.ok(sim.onGround && !sim.auto)
        assert.equal(sim.speed, 0)
        const parked = sim.z
        sim.setPlane(from)
        assert.equal(sim.z, parked)
        assert.ok(sim.onGround && Math.abs(agl(sim)) < 1e-4)
        assert.equal(sim.speed, 0)
      }
    }
})
