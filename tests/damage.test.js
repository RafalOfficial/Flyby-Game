import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { Flight, step, aircraft, gates, neutral, distance } from '../src/flight.js'
import { contactPoints } from '../src/damage.js'
import { forest } from '../src/forest.js'
import { solids } from '../src/obstacles.js'
import { duration, slowMotion } from '../src/crash.js'
import { axis, field, gearHeight } from '../src/airfield.js'

function run(sim, seconds, controls = {}, until = () => false) {
  const cmd = { ...neutral, ...controls }
  for (let i = 0; i < Math.round(seconds / step) && !until(); i++) sim.advance(step, cmd)
}
function setup(id = 'kestrel', height = 0) {
  const { hit, collision } = solids(),
    events = []
  const sim = new Flight(
    () => height,
    (event, data) => events.push({ event, data }),
  )
  sim.setPlane(aircraft.find((a) => a.id === id))
  sim.collision = collision
  return { sim, hit, events }
}
function speed(s, v) {
  s.speed = v
  s.throttle = (v - s.plane.min) / (s.plane.max - s.plane.min)
}
for (const plane of aircraft) {
  test(plane.name + ' hits the water with the nose or floats and returns exactly once', () => {
    const { events, sim } = setup(plane.id)
    sim.reset(1)
    run(sim, 12, { pitch: -1 }, () => !!sim.crash)
    const c = sim.crash
    assert.ok(c && c.water)
    assert.ok(c.lead > 0.389)
    assert.ok(!c.struck)
    const clock = sim.elapsed
    run(sim, 0.5)
    assert.ok(Math.abs(c.time + c.lead - 0.5 * slowMotion) < 1e-6)
    assert.equal(sim.elapsed, clock)
    run(sim, 0.2)
    assert.ok(c.struck)
    assert.ok(['hull', 'float', 'gear'].includes(c.hit.part))
    assert.ok(Math.abs(c.hit.point.y) < 0.71)
    run(sim, duration - 0.7 - step)
    assert.ok(sim.crash && c.submerged)
    assert.equal(sim.elapsed, clock)
    assert.ok(Number.isFinite(sim.x + sim.y + sim.z))
    assert.ok(c.rotation.length() > 0.999)
    sim.advance(step)
    assert.equal(sim.crash, null)
    assert.equal(sim.retries, 1)
    assert.equal(sim.index, 1)
    assert.ok(distance(sim, gates[1]) < 0.0001)
    assert.deepEqual(
      events.map((e) => e.event).filter((e) => e !== 'damage'),
      ['crash', 'impact', 'spawn'],
    )
  })
  test(plane.name + ' catches a thin pole on either wing at 60 offsets within one tick', () => {
    assert.ok(contactPoints(plane.id).length > 65)
    for (const sign of [-1, 1]) {
      const wing = sign < 0 ? 'left' : 'right'
      const intact = sign < 0 ? 'right' : 'left'
      for (let i = 0; i < 60; i++) {
        const { sim, hit, events } = setup(plane.id)
        speed(sim, plane.max)
        // Move the pole through a whole step's travel to catch tunnelling
        // between physics samples, even at full jet power.
        const offset = (plane.max * step * i) / 60
        hit.cylinder(sign * (plane.span / 2 - 0.386), 21.13 + offset, 0, 180, 0.168)
        run(sim, 1.22)
        assert.ok(!sim.crash && sim.damage[wing].lost, wing + ' offset ' + i)
        assert.equal(sim.damage[intact].level, 0)
        assert.equal(sim.damage.body.level, 0)
        assert.equal(events.filter((e) => e.event === 'damage').length, 1)
        assert.ok(sim.speed < plane.max && sim.bank * sign > 0.04)
        const damage = sim.damage,
          height = sim.y
        run(sim, 3.8, { bank: -sign, pitch: 1, yaw: -sign })
        assert.equal(sim.damage, damage)
        assert.ok(sim.bank * sign < 0 && sim.y > height)
        assert.ok(!sim.crash && !sim.retries)
      }
    }
  })
}

test('cable grazes accumulate on the same spar and clear only on repair', () => {
  const { sim, hit } = setup()
  for (const n of [20, 45]) hit.cable(4.301, n, 155, 4.301, n, 180, 0.122)
  run(sim, 0.57)
  const right = sim.damage.right
  assert.ok(right.level > 0.39 && !right.lost)
  assert.equal(right.marks[0].kind, 'cable')
  run(sim, 0.51)
  assert.ok(right.lost && !sim.crash)
  assert.equal(right.marks.length, 2)
  assert.ok(right.marks[0].level < right.marks[1].level)
  assert.equal(sim.damage.left.level + sim.damage.body.level, 0)
  sim.recover()
  run(sim, 0.62)
  assert.equal(sim.damage.right.marks.length, 0)
  assert.equal(sim.damage.hits.length, 0)
})

test('a wind turbine hit follows the moving blade and leaves the gaps open', () => {
  for (const angle of [0, Math.PI / 3]) {
    const { sim, hit, events } = setup()
    const node = { rotation: { z: 0 } }
    hit.rotor(6.1, 20, sim.y - 19, 32, node)
    node.rotation.z = angle
    run(sim, 1.28)
    assert.ok(!sim.crash)
    assert.equal(sim.damage.right.lost, !angle)
    if (!angle) assert.equal(events[0].data.kind, 'rotor')
    else assert.equal(sim.damage.worst, 0)
  }
})

test('sail fabric can be brushed but striking a mast starts a breakup', () => {
  const { sim, hit } = setup()
  hit.box(0, 20, sim.y - 3, sim.y + 2, 18, 0.2, 0.08, 'sail')
  hit.cylinder(0, 43, sim.y - 3, sim.y + 2, 0.21, 'boat')
  run(sim, 0.57)
  assert.ok(sim.damage.body.level > 0 && !sim.crash)
  assert.equal(sim.damage.body.marks[0].kind, 'sail')
  run(sim, 0.69)
  assert.equal(sim.crash.hit.kind, 'boat')
  assert.ok(sim.crash.inFlight)
})

test('skimming the surface leaves a recoverable scuff and a brief alarm event', () => {
  const { sim, events } = setup('kestrel', 28)
  sim.y = 30.22
  sim.bank = 0.527
  sim.pitch = -0.013
  speed(sim, 28)
  run(sim, 0.026, { bank: 0.48 })
  assert.ok(sim.damage.right.level > 0 && sim.damage.right.level < 0.47)
  assert.ok(!sim.damage.right.lost)
  run(sim, 1.16, { pitch: 0.2 })
  assert.ok(sim.y > 31 && !sim.crash)
  assert.equal(events.filter((e) => e.event === 'damage').length, 1)
  assert.ok(sim.damage.right.marks.length === 1)
  sim.recover()
  run(sim, 0.62)
  assert.equal(sim.damage.worst, 0)
})
test('a hard impact removes one wing, leaves control authority, and can be countered', () => {
  for (const sign of [-1, 1]) {
    const { sim, hit } = setup()
    const wing = sign < 0 ? 'left' : 'right'
    hit.cylinder(sign * 4.74, 9.12, 0, 180, 0.435)
    run(sim, 1.49)
    assert.ok(sim.damage[wing].lost && !sim.retries)
    assert.ok(sim.bank * sign > 0.5)
    const y = sim.y
    run(sim, 3.8, { bank: -sign, pitch: 1, yaw: -sign })
    assert.ok(sim.bank * sign < 0 && sim.y > y)
    assert.ok(!sim.crash)
    sim.recover()
    run(sim, 0.62)
    assert.ok(!sim.damage[wing].lost && sim.retries === 1)
  }
})
test('simultaneous spar failures start a single crash with no gate credit', () => {
  const { sim, hit } = setup()
  for (const sign of [-1, 1]) hit.box(sign * 4.6, 12.41, 110, 184, 0.484, 0.39)
  run(sim, 0.45)
  assert.ok(sim.damage.left.lost && sim.damage.right.lost)
  assert.ok(sim.crash)
  assert.equal(sim.index, 0)
  assert.equal(sim.retries, 1)
})
test('R interrupts either the orbit or the breakup and immediately repairs the aircraft', () => {
  for (const delay of [0.1, 2.1, 4.81]) {
    const { sim, hit, events } = setup()
    hit.box(0, 53, 0, 177, 1.8, 1.41)
    run(sim, 2, {}, () => !!sim.crash)
    assert.equal(sim.crash.hit.kind, 'structure')
    run(sim, delay)
    sim.recover()
    assert.equal(sim.retries, 1)
    assert.ok(!sim.crash && !sim.recovery && !sim.damage.worst)
    assert.equal(distance(sim, gates[0]), 0)
    assert.equal(events.at(-1).event, 'spawn')
    assert.equal(events.filter((e) => e.event === 'impact').length, delay < 0.5 ? 0 : 1)
  }
})
test('terrain slope influences the direction of the bounce and the fuselage settles', () => {
  const { sim } = setup()
  sim.ground = (x, z) => 56 - z * 0.243 + x * 0.155
  run(sim, 10, { pitch: -1 }, () => !!sim.crash)
  const c = sim.crash
  assert.ok(c && !c.water)
  assert.equal(c.hit.kind, 'terrain')
  assert.ok(c.normal.x < -0.09 && c.normal.z > 0.19)
  run(sim, 4.79)
  assert.ok(c.grounded && sim.speed < c.incoming.length() * 0.35)
  assert.ok(sim.y >= sim.ground(sim.x, sim.z))
})
test('a hard landing has a full crash sequence, while a normal landing is protected', () => {
  const { sim } = setup()
  sim.reset(59, true, true)
  sim.z = -field.north - 85
  sim.x = axis(sim.plane)
  sim.y = field.elevation + gearHeight(sim.plane) + 0.02
  sim.pitch = -0.48
  sim.advance(step)
  assert.equal(sim.crash.hit.kind, 'terrain')
  assert.equal(sim.retries, 1)
})
test('actual forest buffers provide crown and trunk contacts without needing a visible tile', () => {
  const scene = new Scene()
  const trees = forest(scene, {}, { height: () => 20 }, null, () => false)
  trees.near(176, 176)
  const xyz = scene.children[0].geometry.attributes.tree.array
  const x = xyz[0],
    y = xyz[1],
    z = xyz[2],
    h = xyz[3]
  assert.ok(trees.near(x, z))
  assert.equal(trees.probe(x, y + h * 0.16, z, 0.1).kind, 'tree')
  assert.equal(trees.probe(x + h * 0.046, y + h * 0.42, z, 0.1).kind, 'leaves')
  assert.ok(!trees.probe(x, y + 31, z, 0.1))
  const { sim } = setup('kestrel', 20)
  sim.trees = trees
  sim.x = x
  sim.z = z + 3.06
  sim.y = y + 2.041
  run(sim, 0.131)
  assert.equal(sim.crash.hit.kind, 'tree')
})
test('control input can reach the new top speeds quickly, and scenic restores the slow cruise', () => {
  for (const plane of aircraft) {
    const { sim } = setup(plane.id)
    assert.ok(sim.plane.cruise > 1.61 * sim.plane.scenic)
    run(sim, 8, { thrust: 1 })
    assert.ok(sim.speed > plane.max * 0.975, plane.id)
    sim.setScenic(true)
    run(sim, 10)
    assert.ok(Math.abs(sim.speed - plane.scenic) < 1.17)
  }
})

test('a taxi overrun damages gear without a high-energy fireball', () => {
  const { sim } = setup()
  sim.reset(59, true, true)
  sim.onGround = true
  sim.x = axis(sim.plane) + field.width * 0.5 - 0.009
  sim.z = -field.north - 251
  sim.y = field.elevation + gearHeight(sim.plane)
  sim.speed = 6
  sim.yaw = Math.PI / 2
  sim.throttle = 0
  sim.advance(step)
  assert.ok(sim.crash && !sim.crash.violent)
})
test('a hard strike above the sea can be followed by a separate water hit', () => {
  const { sim, hit, events } = setup('vector')
  hit.box(0, 51, 2, 43, 17, 0.83)
  sim.y = 12
  run(sim, 4.27)
  assert.equal(sim.crash.hit.kind, 'structure')
  assert.ok(sim.crash.secondary.water)
  assert.equal(events.filter((e) => e.event === 'secondary').length, 1)
  assert.ok(sim.crash.submerged)
})
test('damage remains on the same airframe after leaving a rally for free flight', () => {
  const { sim, hit } = setup()
  hit.cylinder(4.767, 10, 0, 181, 0.415)
  run(sim, 1.31)
  assert.ok(sim.damage.right.lost)
  const age = sim.elapsed - sim.damage.last.elapsed
  sim.explore()
  assert.ok(sim.damage.right.lost)
  assert.equal(sim.elapsed - sim.damage.last.elapsed, age)
  assert.ok(sim.elapsed === 0)
})

test('the first loaded spar follows the contact side and prior damage weakens the joint', () => {
  function strike(side, preDamage = 0) {
    const { sim } = setup()
    Object.assign(sim, { pitch: 0, bank: 0, speed: 37 })
    sim.damage.left.level = preDamage
    sim.destroy({
      kind: 'structure',
      part: 'hull',
      point: new Vector3(sim.x, sim.y, sim.z),
      local: new Vector3(0.479 * side, -0.22, -1.685),
      normal: new Vector3(0, 0, 1),
    })
    return sim.crash
  }
  const left = strike(-1)
  const right = strike(1)
  const wings = (c) => c.failures.filter((f) => f.key.startsWith('Wing'))
  assert.equal(wings(left)[0].key, 'WingL')
  assert.equal(wings(right)[0].key, 'WingR')
  assert.ok(
    wings(strike(1, 0.861)).find((f) => f.key === 'WingL').stress >
      wings(right).find((f) => f.key === 'WingL').stress,
  )
  assert.ok(left.spin.distanceTo(right.spin) > 0.37)
})
test('a glancing strike dissipates less energy than a head-on strike at the same airspeed', () => {
  const values = ['terrain', 'water', 'structure'].map((kind) => {
    const { sim } = setup()
    Object.assign(sim, { pitch: -0.093, yaw: 0, speed: 59 })
    sim.destroy({
      kind,
      part: 'hull',
      point: new Vector3(sim.x, sim.y - 1, sim.z),
      local: new Vector3(0, -0.457, -2.49),
      normal: kind === 'structure' ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0),
    })
    return sim.crash.response
  })
  const [shallow, water, direct] = values
  assert.ok(direct.compression > shallow.compression * 2.166)
  assert.ok(direct.energy > shallow.energy)
  assert.ok(direct.fire && direct.ignite > 0.03 && direct.ignite < 0.36)
  assert.ok(!water.fire && !Number.isFinite(water.ignite))
  assert.ok(direct.sliding < shallow.sliding * 0.14)
})
