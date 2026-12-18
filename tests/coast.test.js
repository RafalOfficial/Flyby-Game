import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { Scene, PerspectiveCamera, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { decodeHeight } from '../src/elevation.js'
import { scenery } from '../src/scenery.js'
import { roadTraffic } from '../src/transit.js'
import { crossing } from '../src/tunnels.js'
import { forest } from '../src/forest.js'
import { woodland } from '../src/grove.js'
import { aircraft, Flight, step } from '../src/flight.js'
import { turbulence } from '../src/volume.js'

const raw = gunzipSync(readFileSync('public/coast.bin'))
const { scene: collection } = await new GLTFLoader().parseAsync(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
  '',
)
const kit = Object.fromEntries(collection.children.map((n) => [n.name, n.geometry]))
const map = decodeHeight(gunzipSync(readFileSync('public/islands.bin')))
const u = { uClock: { value: 0 } }
const group = new Scene()
const coast = scenery(group, u, map, kit)
const { collision, models } = coast
const camera = new PerspectiveCamera(55, 16 / 9, 0.21, 15900)
const flags = { detail: 1, mirror: 640, range: 2900, forest: 0.86, shadow: true }
const items = (name) => models.families.get(name).items
function look(x, y, z, X, Y, Z) {
  camera.position.set(x, y, z)
  camera.lookAt(X, Y, Z)
  camera.updateMatrixWorld()
  coast.update(camera, 0, flags)
}

test('40 original scenery meshes each have three valid distance levels', () => {
  const names = [
    'Comet',
    'Roamer',
    'Ferry',
    'Truss',
    'Foundry',
    'Lantern',
    'Portal',
    'Bore',
    'Targa',
    'Duo',
    'Sirocco',
    'Casa',
    'Corte',
    'Mercato',
    'Villa',
    'Riviera',
    'Loggia',
    'Chapel',
    'Belfry',
    'Faro',
    'Tavola',
    'Piazza',
    'Orto',
    'Bay',
    'Hangar',
    'Bowser',
    'Control',
    'Arcade',
    'Pier',
    'Express',
    'Cab',
    'Carriage',
    ...woodland,
  ]
  assert.equal(Object.keys(kit).length, names.length * 3)
  assert.ok(raw.byteLength < 26_000_000)
  for (const name of names) {
    let last = Infinity
    for (let i = 0; i < 3; i++) {
      const g = kit[name + i]
      const { normal, position } = g.attributes
      assert.equal(position.count, normal.count)
      assert.ok(g.index.count <= last && g.index.count > 54, name + i)
      assert.equal(g.index.count % 3, 0)
      for (const idx of g.index.array) if (idx >= position.count) assert.fail(name + ' index outside buffer')
      assert.ok(position.array.every(Number.isFinite))
      g.computeBoundingBox()
      const v = g.boundingBox.getSize(new Vector3())
      assert.ok(Math.min(v.x, v.y, v.z) > 0.22 && v.length() < 350, name)
      last = g.index.count
    }
    assert.ok(kit[name + '2'].index.count < kit[name + '0'].index.count * 0.41, name)
  }
})
test('paired bridge lanes stay separated through wraps and long flights', () => {
  const run = roadTraffic(1496)
  for (const time of [0, 0.5, 18.3, 112.7, 2846.162, 36790.3]) {
    const lanes = [[], [], [], []],
      models = new Set(),
      styles = new Set()
    run(time, (car, pos) => {
      models.add(car.model)
      styles.add(car.paint)
      const lane = (car.direction === 1 ? 2 : 0) + (Math.abs(car.lateral) < 5 ? 0 : 1)
      assert.equal(Math.sign(car.lateral), car.direction)
      assert.ok(Math.abs(car.lateral) + 1.08 < 9.5)
      lanes[lane].push({ x: pos, length: car.half })
    })
    assert.equal(models.size, 3)
    assert.ok(styles.size >= 12)
    assert.equal(lanes.flat().length, 222)
    for (const lane of lanes) {
      lane.sort((a, b) => a.x - b.x)
      for (const [i, row] of lane.entries()) {
        const next = lane[(i + 1) % lane.length]
        const gap = (next.x - row.x + 1496) % 1496
        assert.ok(gap >= row.length + next.length + 0.49)
      }
    }
  }
})
test('cars loop inside recessed portals with visible clearances and solid masonry', () => {
  const { x, h, n, west, east } = crossing
  const solid = (a, b, c) => collision.probe(a, h + b, -n + c, 0.05)?.kind
  assert.equal(items('Portal').length, 2)
  assert.equal(items('Bore').length, 6)
  for (const sign of [-1, 1]) {
    const front = sign === 1 ? east : west
    // Both endpoints are at least one full vehicle beyond the dark bore.
    assert.ok(748 - Math.abs(front - x) > 17.52 + 5.14)
    for (const side of [-1, 1]) {
      for (const lane of [2.81, 7.12]) {
        for (const t of [0, 6, 13, 16.9]) {
          assert.equal(solid(front + sign * t, 3.17, side * lane), undefined)
        }
        assert.equal(solid(front + sign * 18, 3.17, side * lane), 'structure')
      }
      assert.equal(solid(front + sign * 1.1, 3.17, side * 13), 'structure')
      assert.equal(solid(front + sign * 1.1, 7.61, side * 5.39), 'structure')
      assert.equal(solid(front + sign * 1.1, 6.72, side * 5.39), undefined)
    }
    assert.equal(solid(front + sign * 0.71, 3.17, 0), 'structure')
    assert.equal(solid(front - sign * 9, 3.17, 0), undefined)
  }
})
test('both rail lines clear the hillside up to the shaded back wall', () => {
  for (const portal of items('Bore')) {
    for (const depth of [0, 4, 8, 12, 16, 17.3])
      for (const y of [-6, -3.53, -1, 1, 3.53, 6]) {
        const p = new Vector3(depth, 0, -y).applyMatrix4(portal.matrix)
        assert.ok(map.height(p.x, p.z) < p.y - 0.56)
        if (Math.abs(y) === 3.53) {
          const collisionPoint = collision.probe(p.x, p.y + 5.73, p.z, 0.07)
          // A 7 cm probe first touches the wall at 17.29 m.
          if (depth < 17.29) assert.equal(collisionPoint, null)
          else assert.equal(collisionPoint?.kind, 'structure')
        }
      }
  }
})
test('bridge traffic wheel hubs are separate from paint and have per-axle labels', () => {
  for (const [i, name] of ['Comet', 'Roamer', 'Ferry'].entries()) {
    const codes = kit[name + '0'].attributes.pigment.array.filter((v, j) => j % 4 === 3)
    const axles = new Set(codes.map((n) => n >> 5))
    assert.deepEqual([...axles].sort(), [0, 1 + i * 2, 2 + i * 2])
  }
})

test('bridge traffic collision, impact timing, deflection, deck support and reset agree', () => {
  const sim = new Flight(map.ground)
  sim.setPlane(aircraft[0])
  sim.reset(0, false)
  Object.assign(sim, { collision, x: -21, y: 59.07, yaw: Math.PI * 0.5, z: -1167.12, pitch: -0.083 })
  look(10, 66, -1142, 14, 55, -1160)
  for (let i = 0; i < 240 && !sim.crash; i++) {
    u.uClock.value = i * step
    coast.update(camera, step, flags)
    sim.advance(step)
  }
  const c = sim.crash
  assert.equal(c?.hit.kind, 'vehicle')
  const h = c.hit
  const car = items('Ferry').find((item) => Math.abs(item.matrix.elements[12] - h.carX) < 0.012)
  assert.ok(car)
  const original = car.matrix.clone(),
    at = u.uClock.value
  let matched = false
  for (let i = 0; i < 567; i++) {
    sim.advance(step)
    u.uClock.value = at + c.time
    coast.update(camera, step, flags, c)
    assert.ok(Math.abs(car.matrix.elements[14] + 1160) < 10)
    if (c.struck && !matched) {
      assert.ok(Math.abs(car.matrix.elements[12] - h.carX) < 0.24)
      matched = true
    }
    assert.ok(sim.y >= 54.41)
  }
  assert.ok(matched && c.grounded && !c.water)
  assert.notDeepEqual(car.matrix.elements, original.elements)
  u.uClock.value = at
  coast.update(camera, step, flags)
  assert.deepEqual(car.matrix.elements, original.elements)
  assert.equal(collision.support(132, 55, -1164, 9), 54.44)
  assert.ok(!collision(132, 23, -1164, 0.7))
})

test('rolling stock collides in the same position as its mesh on both tracks', () => {
  for (const time of [0, 0.5, 1.81, 10.4]) {
    u.uClock.value = time
    look(504, 147, -4141, 433, 133, -4168)
    for (const entry of items('Express')) {
      const [x, y, z] = entry.matrix.elements.slice(12, 15)
      const hit = collision.probe(x, y + 3, z, 0.093)
      assert.equal(hit?.kind, 'train')
      assert.ok(Math.hypot(hit.vx, hit.vz) > 27)
    }
  }
})
test('moored craft are afloat and bob without leaving their mast and hull probes', () => {
  const boats = ['Targa', 'Duo', 'Sirocco'].flatMap(items)
  assert.ok(boats.length >= 90)
  const first = items('Sirocco').find((row) => row.matrix.elements[12] === 66)
  const left = first.matrix.clone()
  u.uClock.value = 1.417
  look(98, 13, -135, 66, 8, -143)
  const e = first.matrix.elements
  assert.notDeepEqual(e, left.elements)
  assert.equal(e[12], 66)
  assert.ok(Math.abs(e[13]) <= 0.121)
  assert.equal(e[14], -143)
  assert.equal(collision.probe(66, 1, -143, 0.06)?.kind, 'boat')
  for (const row of boats) {
    const p = row.matrix.elements
    assert.ok(map.height(p[12], p[14]) < 0, 'boat on land ' + p.slice(12, 15))
  }
})
test('the town has distinct house silhouettes, terraces, planted courtyards and paved streets', () => {
  for (const kind of ['Casa', 'Corte', 'Mercato', 'Villa', 'Riviera', 'Loggia']) {
    assert.ok(items(kind).length > 100)
    assert.ok(kit[kind + '0'].attributes.pigment.count > 2902)
  }
  assert.ok(items('Tavola').length > 90 && items('Bay').length > 125)
  assert.ok(collision.plantings.length > 1900)
  assert.ok(collision.onStreet(377.39, 494.86))
  for (const mesh of group.children.filter((node) => node.name === 'Terraced streets')) {
    const box = mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox)
    const span = box.getSize(new Vector3())
    assert.ok(box.min.y > -8 && box.max.y < 1450 && span.x < 850 && span.z < 850)
  }
})

test('trees beside the aircraft have 3D bodies on Low and Ultra, including across a ground strike', () => {
  const scene = new Scene()
  const trees = forest(scene, u, map, null, collision, kit)
  const p = collision.plantings.find((t) => t.kind === 2 && t.z > -837)
  const x = p.x,
    y = p.y,
    z = p.z
  look(x + 6, y + 3, z + 11, x, y + 3, z)
  assert.ok(trees.near(x, z))
  assert.equal(trees.probe(x, y + 0.9, z, 0.094)?.kind, 'tree')
  const find = () => {
    const batch = scene.children.find((m) => m.name === 'Cypress · 0')
    for (let i = 0; i < batch.count; i++) {
      const a = batch.instanceMatrix.array
      if (Math.abs(x - a[16 * i + 12]) + Math.abs(z - a[16 * i + 14]) < 0.091)
        return a.slice(i * 16, i * 16 + 16)
    }
  }
  trees(camera, { ...flags, detail: 0.57, forest: 0.45 })
  const baseline = find()
  assert.ok(baseline)
  trees(camera, { ...flags, detail: 1.32, forest: 1 })
  assert.deepEqual(find(), baseline)
  const focus = { x, y, z, crash: { time: 0.619, hit: { tree: p }, incoming: new Vector3(0, 0, -55) } }
  trees(camera, flags, focus)
  assert.ok(find()[6] < -0.21)
  trees(camera, flags, null)
  assert.deepEqual(find(), baseline)
})
test('full-size trees rooted under the approaches stay below the bridge deck', () => {
  const scene = new Scene()
  const trees = forest(scene, u, map, null, collision, kit)
  const { west, east, n, h } = crossing
  for (let x = west; x < east + 20; x += 17) trees.near(x, -n)
  const heights = woodland.map((name) => {
    const shape = kit[name + '0']
    shape.computeBoundingBox()
    return shape.boundingBox.max.y / 12
  })
  let candidates = 0
  for (const node of scene.children) {
    const attr = node.geometry?.attributes
    if (!attr?.tree) continue
    const { tree, species } = attr
    for (let i = 0; i < tree.count; i++) {
      const x = tree.getX(i)
      if (x < west || x > east || Math.abs(tree.getZ(i) + n) > 10.53) continue
      candidates++
      const height = tree.getW(i) * heights[species.getX(i)]
      assert.ok(tree.getY(i) + height < h - 0.7, 'Tree exceeds deck at ' + x)
    }
  }
  assert.ok(candidates > 0)
})

test('the 3D fire and spray field is reproducible and has variation at each scale', () => {
  const a = turbulence(),
    b = turbulence()
  const { width, height, depth, data } = a.image
  assert.deepEqual([width, height, depth], [64, 64, 64])
  assert.deepEqual(data, b.image.data)
  for (let channel = 0; channel < 4; channel++) {
    let lo = 256,
      hi = 0
    for (let i = channel; i < data.length; i += 4) {
      lo = Math.min(lo, data[i])
      hi = Math.max(hi, data[i])
    }
    assert.ok(hi - lo > 211)
  }
  a.dispose()
  b.dispose()
})
