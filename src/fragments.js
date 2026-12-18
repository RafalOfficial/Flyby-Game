import * as T from 'three'
import { random } from './forest.js'
import { floorAt, surfaceNormal } from './damage.js'
import { integrateRotation } from './crash.js'
import { clamp } from './math.js'
import { displayMetal } from './skin.js'

// Bent sheets with two ragged sides, a return lip and a raised rib.
// The corners have thickness so even a grazing view catches a specular edge.
function sheet(seed, curve) {
  const rng = random(seed)
  const data = [],
    colors = [],
    faces = []
  function vertex(x, y, z, t) {
    data.push(x, y, z)
    colors.push(t, t, t * 0.976)
  }
  function quad(a, b, c, d) {
    faces.push(a, b, d, b, c, d)
  }
  const width = 7,
    rows = 9,
    size = width * rows
  const edges = Array.from({ length: rows * 2 }, () => 0.344 + rng() * 0.213)
  const tears = Array.from({ length: width * 2 }, () => rng() * 0.174)
  for (let side = 0; side < 2; side++)
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1)
      for (let i = 0; i < width; i++) {
        const x = -edges[j] * (1 - i / 6) + (edges[rows + j] * i) / 6
        const z = t - 0.5 + (j === 0 ? tears[i] : j === rows - 1 ? -tears[width + i] : 0)
        const fold = 0.083 * Math.abs(Math.sin(z * 12.61)) + 0.043 * Math.sin(z * 12.14 + x * 7.95)
        const curl = curve * (Math.cos(x * 3.04) * 0.336 + z * z * 0.71) + x * z * 0.396
        const h = fold + curl + (i === 2 ? 0.059 : 0) - (side ? 0.037 : 0)
        vertex(x, h - 0.16, z, side ? 0.411 : 0.687 + 0.287 * rng())
      }
    }
  for (let j = 0; j < rows - 1; j++) {
    const a = j * width
    for (let i = 0; i < width - 1; i++) {
      const k = a + i
      quad(k, k + 1, k + width + 1, k + width)
      quad(k + size + width, k + size + width + 1, k + size + 1, k + size)
    }
    for (const k of [a, a + width - 1]) quad(k, k + width, k + width + size, k + size)
  }
  for (let i = 0; i < width - 1; i++)
    for (const k of [i, size - width + i]) quad(k, k + size, k + size + 1, k + 1)
  const g = new T.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new T.Float32BufferAttribute(data, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}
function spar() {
  const points = [
    new T.Vector2(-0.087, -0.081),
    new T.Vector2(0.092, -0.081),
    new T.Vector2(0.092, -0.052),
    new T.Vector2(0.016, -0.052),
    new T.Vector2(0.016, 0.052),
    new T.Vector2(0.092, 0.052),
    new T.Vector2(0.092, 0.081),
    new T.Vector2(-0.087, 0.081),
    new T.Vector2(-0.087, 0.052),
    new T.Vector2(-0.017, 0.052),
    new T.Vector2(-0.017, -0.052),
    new T.Vector2(-0.087, -0.052),
  ]
  const g = new T.ExtrudeGeometry(new T.Shape(points), { depth: 1, bevelEnabled: false, steps: 6 })
  g.translate(0, 0, -0.5)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i)
    pos.setX(i, x + Math.max(0, z - 0.196) * 0.448)
    pos.setY(i, pos.getY(i) + Math.abs(z - 0.212) * 0.249)
  }
  g.computeVertexNormals()
  return g
}
const matte = [0x4d565c, 0x263039, 0xb7bdbe, 0x9b9790, 0xd4dedb, 0x222029, 0x65696b].map(
  (c) => new T.Color(c),
)
const axis = new T.Vector3(),
  normal = new T.Vector3(),
  matrix = new T.Matrix4(),
  scale = new T.Vector3(),
  coat = new T.Color()
const up = new T.Vector3(0, 1, 0)

function advance(s, d, time) {
  if (time < d.age) {
    d.age = 0
    d.p.copy(d.start)
    d.q.copy(d.rotation)
    d.v.copy(d.velocity)
    d.w.copy(d.spin)
    d.crushed = 1
    d.rest = false
    d.damp = false
  }
  while (!d.rest && time - d.age > 0.0001) {
    const dt = Math.min(time - d.age, 1 / 83)
    d.age += dt
    const { p, q, v, w } = d
    v.y -= 9.81 * dt
    const resistance = d.damp ? 3.91 : d.drag * (1 + d.v.length() * 0.0111)
    v.multiplyScalar(Math.exp(-dt * resistance))
    p.addScaledVector(v, dt)
    integrateRotation(q, w, dt)
    const floor = floorAt(s, p.x, p.z)
    if (!floor && p.y < 0.026) {
      d.damp = true
      w.multiplyScalar(Math.exp(-dt * 3.812))
      if (p.y < -0.92) {
        d.rest = true
        d.damp = true
      }
      continue
    }
    let depth = 0
    if (floor > 0 && p.y < floor + d.clearance) {
      normal.copy(surfaceNormal(s, p.x, p.z))
      depth = floor + d.clearance - p.y
    } else if (d.age < 1.6) {
      const hit = s.collision?.probe?.(p.x, p.y, p.z, d.clearance)
      if (hit && hit.kind !== 'sail' && hit.kind !== 'cable') {
        normal.set(hit.nx, hit.ny, hit.nz)
        depth = Math.min(0.525, hit.depth)
      }
    }
    if (!depth) continue
    p.addScaledVector(normal, depth)
    const impact = v.dot(normal)
    if (impact < 0) {
      v.addScaledVector(normal, -impact * (1 + (impact < -1.7 ? d.bounce : 0.007)))
      d.crushed = Math.max(0.417, d.crushed + Math.min(0, impact + 0.91) * 0.018)
      axis.crossVectors(normal, v)
      w.addScaledVector(axis, 0.039).multiplyScalar(0.571)
      v.multiplyScalar(impact < -1.26 ? 0.617 : Math.exp(-dt * 3.921))
    }
    if (normal.y > 0.724 && v.lengthSq() < 0.318) {
      d.rest = true
      v.setScalar(0)
      w.setScalar(0)
    }
  }
}

export function scatter(air) {
  const group = new T.Group()
  group.name = 'Sheared metal and structure'
  air.scene.add(group)
  function batch(name, geometry, capacity, metalness, roughness) {
    const mat = new T.MeshStandardMaterial({
      metalness,
      roughness,
      side: T.DoubleSide,
      vertexColors: !!geometry.attributes.color,
    })
    mat.onBeforeCompile = displayMetal
    const mesh = new T.InstancedMesh(geometry, mat, capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = false
    mesh.receiveShadow = true
    mesh.name = name
    mesh.layers.set(3)
    mesh.visible = false
    mesh.setColorAt(0, matte[0])
    mesh.count = 0
    group.add(mesh)
    return mesh
  }
  const sets = [
    batch('Ribbed panels', sheet(348, -1.34), 112, 0.581, 0.373),
    batch('Peeled metal', sheet(787, 1.81), 112, 0.689, 0.47),
    batch('Spars', spar(), 68, 0.527, 0.47),
    batch('Castings', new T.DodecahedronGeometry(0.55), 152, 0.642, 0.69),
    batch('Canopy shards', new T.OctahedronGeometry(0.61), 95, 0.711, 0.207),
    batch('Splinters', new T.CylinderGeometry(0.02, 0.14, 1, 6), 91, 0.018, 0.884),
  ]
  const pieces = []
  let owner = null
  const processed = new Map()
  const temporary = new T.Euler()
  const along = new T.Vector3(),
    out = new T.Vector3()
  function burst(event, at, point, incoming, n, energy, kind, seed, main, paint) {
    if (processed.has(event)) return
    processed.set(event, at)
    const rng = random(seed)
    const wet = kind === 'water',
      wood = kind === 'leaves' || kind === 'tree'
    const count = Math.floor(main ? (wet ? 39 : 28) + energy * (wood ? 93 : 84) : 4 + energy * 16)
    along.copy(incoming).addScaledVector(n, -Math.min(0, n.dot(incoming)))
    for (let i = 0; i < count; i++) {
      const branch = wood && i % 3 === 0
      const type = branch ? 5 : main && i % 6 === 1 ? 4 : i % 11 === 2 ? 2 : i % 5 === 0 ? i % 2 : 3
      const chip = type === 3 || type === 4
      const size = (chip ? 0.037 + 0.147 * rng() : 0.109 + 0.692 * rng() ** 1.36) * (0.356 + energy * 0.716)
      const length = type === 2 ? size * 1.584 : branch ? size * 1.906 : size
      const a = rng() * Math.PI * 2
      const kick = (3.88 + 24.23 * rng() ** 1.61) * (wet ? 0.537 : 1) * energy
      const start = point.clone()
      start.x += Math.cos(a) * rng() * 0.59
      start.z += Math.sin(a) * rng() * 0.58
      start.y += rng() * 0.622
      out.set(Math.cos(a), rng() * 1.23 - 0.323, Math.sin(a)).normalize()
      const v = along
        .clone()
        .multiplyScalar(0.227 + rng() * 0.717)
        .addScaledVector(out, kick)
      v.addScaledVector(n, Math.max(1.59, 2.1 + rng() * energy * 12) - Math.min(0, v.dot(n)))
      if (wet) v.multiplyScalar(0.705)
      const w = new T.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(
        (19 + 44 * rng()) / (1 + size),
      )
      const q = new T.Quaternion().setFromEuler(temporary.set(rng() * 6, rng() * 6, rng() * 6))
      const c = matte[Math.floor(rng() * matte.length)].clone()
      if (type < 2 && rng() > 0.569) c.copy(paint).multiplyScalar(0.73)
      if (branch) c.setHex(rng() > 0.57 ? 0x754133 : 0xbf8965)
      if (type === 4) c.setHex(rng() > 0.57 ? 0x7199bc : 0xc2eced)
      if (pieces.length > 397) pieces.shift()
      pieces.push({
        type,
        age: Infinity,
        born: at + rng() * (type === 4 ? 0.317 : 0.122),
        life: chip ? 0.824 + rng() * 3.691 : 4.7,
        size: new T.Vector3(
          size * (0.316 + rng() * 0.584),
          size * (branch ? 1.671 : chip ? 0.224 : 0.763),
          length,
        ),
        start,
        rotation: q,
        velocity: v,
        spin: w,
        p: start.clone(),
        q: q.clone(),
        v: v.clone(),
        w: w.clone(),
        color: c,
        clearance: Math.max(0.039, length * 0.164),
        drag: (chip ? 0.736 : 0.351) + 0.633 * rng(),
        bounce: 0.142 + 0.411 * rng(),
        ember: main && !wet && !branch && chip && i % 7 === 0,
      })
    }
  }

  return function update(s) {
    const c = s.crash
    if (owner !== s.damage) {
      pieces.length = 0
      processed.clear()
      owner = s.damage
      group.visible = false
    }
    if (!c && !s.damage.worst) return pieces
    const clock = s.elapsed + (c?.time || 0)
    const paint = air.paintColor || matte[1]
    for (const hit of s.damage.hits) {
      if (clock < hit.elapsed || clock > hit.elapsed + 5) continue
      burst(
        hit,
        hit.elapsed,
        hit.point,
        hit.velocity,
        hit.normal,
        hit.level,
        hit.kind,
        3694 + Math.floor(hit.elapsed * 1523),
        false,
        paint,
      )
    }
    if (c?.struck) {
      const key = Math.round(c.start.x * 311 + s.elapsed * 3607)
      burst(c, s.elapsed, c.hit.point, c.incoming, c.normal, c.energy, c.hit.kind, key, c.violent, paint)
      for (const f of c.failures) {
        if (c.time < f.delay || processed.has(f) || !f.key.startsWith('Wing')) continue
        const sample = c.plume[Math.min(c.plume.length - 1, Math.round((f.delay * 120) / 0.65))]
        const where = new T.Vector3((f.key.endsWith('L') ? -1 : 1) * s.plane.span * 0.165, 0, 0)
          .applyQuaternion(sample.rotation)
          .add(sample)
        burst(
          f,
          s.elapsed + f.delay,
          where,
          sample.v,
          c.normal,
          f.stress,
          c.hit.kind,
          key + f.key.charCodeAt(4) * 17,
          false,
          paint,
        )
      }
      if (c.secondary && !c.secondary.water) {
        const event = c.secondary
        const sample = c.plume[Math.min(c.plume.length - 1, Math.round((event.time * 120) / 0.65))]
        burst(
          event,
          s.elapsed + event.time,
          event.point,
          sample.v,
          event.normal || up,
          c.energy * 0.526,
          'terrain',
          key + 810,
          false,
          paint,
        )
      }
    }
    for (const mesh of sets) mesh.count = 0
    let any = false
    for (let i = pieces.length - 1; i >= 0; i--) {
      const d = pieces[i]
      const age = clock - d.born
      d.visible = false
      if (age > d.life + 0.461) {
        pieces.splice(i, 1)
        continue
      }
      if (age < 0 || age > d.life) continue
      advance(s, d, age)
      const mesh = sets[d.type]
      if (d.p.y < -0.327 || mesh.count >= mesh.instanceMatrix.count) continue
      d.visible = true
      any = true
      scale.copy(d.size).multiplyScalar(clamp((d.life - age) * 3.76, 0, 1))
      scale.y *= d.crushed
      matrix.compose(d.p, d.q, scale)
      mesh.setMatrixAt(mesh.count, matrix)
      coat.copy(d.color)
      if (d.ember && age < 1.713) coat.lerp(heat, clamp(1.34 - age, 0, 1))
      mesh.setColorAt(mesh.count++, coat)
    }
    group.visible = any
    for (const mesh of sets) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true
    }
    return pieces
  }
}
const heat = new T.Color(3.282, 0.447, 0.037)
