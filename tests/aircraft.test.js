import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { aircraft, Flight, step, neutral } from '../src/flight.js'
import { wreckage } from '../src/wreckage.js'
import { solids } from '../src/obstacles.js'
import { gearHeight } from '../src/airfield.js'
import { airframe } from '../src/airframe.js'

const loader = new GLTFLoader()
const fleet = {}
for (const plane of aircraft) {
  const file = readFileSync(`public/fleet/${plane.id}.glb`)
  assert.equal(file.readUInt32LE(0), 0x46546c67)
  assert.equal(file.readUInt32LE(4), 2)
  assert.equal(file.readUInt32LE(8), file.byteLength)
  const { scene } = await loader.parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    '',
  )
  fleet[plane.id] = scene
}

const uniforms = {
  uSun: { value: new Vector3(1, 1, 1).normalize() },
  uWarm: { value: new Vector3(1, 1, 1) },
  uTwilight: { value: 0 },
}
const air = airframe(uniforms, fleet)
const pose = { bank: 0, pitch: 0, yaw: 0 }
const zero = new Vector3()
for (const plane of aircraft) {
  test(`${plane.name} loads at flight scale with correctly pivoted controls`, () => {
    const body = fleet[plane.id]
    const root = body.children[0]
    assert.equal(body.children.length, 1)
    const bounds = new Box3().setFromObject(root, true)
    const span = bounds.getSize(new Vector3()).x
    assert.ok(Math.abs(plane.span - span) < 0.25, 'wingspan')
    const submerged = plane.id === 'marlin' ? 0.25 : 0
    assert.ok(Math.abs(-bounds.min.y - gearHeight(plane) - submerged) < 0.05, 'wheel / float contact')
    let triangles = 0
    const paints = []
    const surfaces = root.children.filter((n) => n.userData.control)
    body.traverse((n) => {
      if (!n.isMesh || n.geometry.type === 'CircleGeometry') return
      triangles += n.geometry.index.count / 3
      if (n.material.name === 'Paint') paints.push(n.material)
    })
    assert.ok(triangles >= 28000 && triangles < 72000, 'geometry budget')
    let opaqueParts = 0
    root.traverse((n) => {
      if (n.isMesh && !n.material.transparent) opaqueParts++
    })
    assert.ok(opaqueParts < 38, 'single-material assembly budget')
    for (const side of ['L', 'R']) {
      const sections = root.children.filter((n) => n.userData.fragment === 'Wing' + side)
      assert.ok(sections.some((n) => n.name.endsWith('_Wing' + side)))
      assert.ok(sections.some((n) => n.userData.control === 'aileron'))
      assert.ok(root.children.some((n) => n.userData.fragment === 'Rupture' + side && !n.visible))
    }
    assert.ok(paints.length)
    assert.deepEqual(
      new Set(surfaces.map((n) => n.userData.control)),
      new Set(['aileron', 'elevator', 'rudder']),
    )
    for (const node of surfaces) {
      const hinge = node.userData.axis
      assert.ok(Math.abs(Math.hypot(...hinge) - 1) < 1e-5)
      assert.ok(node.position.distanceTo(zero) > 0.07)
    }
    const sim = new Flight()
    sim.setPlane(plane)
    sim.rollRate = 0.76
    sim.pitchRate = -0.5
    sim.slip = 0.52
    air.select(plane, '#87d34c')
    air.update(sim, pose, 1 / 60, 'chase', true)
    assert.ok(paints.every((mat) => mat.color.getHexString() === '87d34c'))
    assert.ok(surfaces.every((n) => n.quaternion.w < 1))
    assert.equal(air.plane.children.filter((n) => n.visible).length, 1)
    const disks = root.children.filter((n) => n.geometry?.type === 'CircleGeometry')
    const spinners = root.children.filter((n) => /_Prop[LR]?$/.test(n.name))
    assert.equal(spinners.length, plane.id === 'vector' ? 0 : plane.id === 'marlin' ? 2 : 1)
    assert.equal(disks.length, spinners.length)
    for (const node of spinners) {
      assert.ok(node.rotation.z > 0)
      assert.ok(
        node.children.every((n) => n.rotation.z === 0),
        'all blade materials turn as one unit',
      )
      const disk = disks.find((n) => n.position.equals(node.position))
      assert.ok(disk && disk.geometry.parameters.radius > 1 && disk.geometry.parameters.radius < 1.34)
    }
    air.update(sim, pose, 1 / 60, 'cockpit', false)
    for (const n of root.children.filter((n) => /_Glass|_Pilot|_Frames/.test(n.name)))
      assert.equal(n.visible, false)
  })
}

test('jet retraction moves only the assembly so the tyres and struts travel together', () => {
  const sim = new Flight()
  const jet = aircraft.find((p) => p.id === 'vector')
  sim.setPlane(jet)
  air.select(jet, jet.color)
  const gear = fleet.vector.children[0].children.find((n) => n.name.endsWith('_Undercarriage'))
  assert.ok(gear)
  air.update(sim, pose, 1, 'chase', false)
  assert.ok(!gear.visible && gear.scale.y < 0.03)
  sim.reset(59, true, true)
  air.update(sim, pose, 0.08, 'chase', false)
  assert.ok(gear.visible && gear.scale.y > 0.24 && gear.scale.y < 0.6)
  assert.ok(gear.children.every((n) => n.scale.y === 1))
  air.update(sim, pose, 1, 'chase', false)
  assert.ok(gear.scale.y > 0.99)
})

const debris = wreckage(air)
for (const plane of aircraft) {
  test(plane.name + ' sheds the whole right assembly with controls and reveals the broken spar', () => {
    const sim = new Flight()
    const { hit, collision } = solids()
    sim.collision = collision
    sim.setPlane(plane)
    sim.speed = plane.max
    sim.throttle = 1
    air.select(plane, plane.color)
    air.update(sim, sim, step, 'chase', true)
    hit.box(plane.span / 2 - 0.543, 27, 0, 180, 0.374, 0.626)
    for (let i = 0; i < 120 && !sim.damage.right.lost; i++) sim.advance(step)
    assert.equal(sim.crash, null)
    assert.ok(sim.damage.right.lost)
    const parts = debris(sim)
    air.update(sim, sim, step, 'chase', true)
    const root = fleet[plane.id].children[0]
    const section = (key) => root.children.filter((n) => n.userData.fragment === key)
    assert.ok(section('WingR').every((n) => !n.visible))
    assert.ok(section('WingL').every((n) => n.visible))
    assert.ok(section('RuptureR').every((n) => n.visible))
    const part = parts.get('WingR')
    assert.ok(part.node.visible)
    const start = part.node.position.clone(),
      q = part.node.quaternion.clone()
    assert.ok(part.node.children.some((child) => child.userData.control === 'aileron'))
    if (plane.id === 'marlin') assert.ok(part.node.children.some((n) => n.name.endsWith('PropR')))
    for (let i = 0; i < 48; i++) sim.advance(step)
    debris(sim)
    assert.ok(part.node.position.distanceTo(start) > 1)
    assert.ok(q.angleTo(part.node.quaternion) > 0.31)
    sim.recover()
    for (let i = 0; i < 76; i++) sim.advance(step)
    assert.equal(debris(sim).size, 0)
    air.update(sim, sim, step, 'chase', true)
    assert.ok(section('WingR').every((n) => n.visible))
    assert.ok(section('RuptureR').every((n) => !n.visible))
  })
}
test('crash debris can be sampled after a long frame or pause without double integration', () => {
  const sim = new Flight(() => 28)
  sim.setPlane(aircraft[1])
  air.select(sim.plane, sim.plane.color)
  const controls = { ...neutral, pitch: -1 }
  for (let i = 0; i < 1200 && !sim.crash; i++) sim.advance(step, controls)
  for (let i = 0; i < 224; i++) sim.advance(step)
  const pieces = debris(sim)
  assert.ok(pieces.get('FinR') && pieces.get('WingL') && pieces.get('EngineR'))
  assert.ok(!pieces.has('Undercarriage'), 'retracted undercarriage cannot fall off separately')
  const wing = pieces.get('WingR')
  const chips = pieces.shards.filter((s) => s.visible)
  assert.ok(chips.length > 64)
  assert.ok(new Set(chips.map((s) => s.type)).size >= 5)
  assert.ok(chips.some((d) => d.p.distanceTo(d.start) > 19))
  const snapshot = chips.map((d) => d.p.toArray())
  const before = wing.node.position.clone()
  for (let i = 0; i < 16; i++) debris(sim)
  assert.equal(wing.node.position.distanceTo(before), 0)
  assert.deepEqual(
    chips.map((d) => d.p.toArray()),
    snapshot,
  )
  assert.ok(wing.node.position.y >= 27.99)
  sim.recover()
  assert.equal(debris(sim).size, 0)
  assert.equal(pieces.shards.length, 0)
})
test('only an extended Vector undercarriage can separate in free flight', () => {
  for (const landing of [false, true]) {
    const sim = new Flight()
    sim.setPlane(aircraft[1])
    sim.reset(landing ? 59 : 0, true, landing)
    air.select(sim.plane, sim.plane.color)
    air.update(sim, sim, 2, 'chase', true)
    const controls = { ...neutral, pitch: -1 }
    for (let i = 0; i < 1200 && !sim.crash; i++) sim.advance(step, controls)
    assert.equal(sim.crash.gearDown, landing)
    for (let i = 0; i < 224; i++) sim.advance(step)
    const pieces = debris(sim)
    assert.equal(!!pieces.get('Undercarriage'), landing)
    sim.recover()
    assert.equal(debris(sim).size, 0)
  }
})
