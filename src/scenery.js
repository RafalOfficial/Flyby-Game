import * as T from 'three'
import { common } from './atmosphere.js'
import { random } from './forest.js'
import { field } from './airfield.js'
import { solids } from './obstacles.js'
import { transit, roadPaints } from './transit.js'
import { crossing, tunnel } from './tunnels.js'
import { coastalModels } from './coast.js'
import { lanes, pavingMaterial, gardens } from './streets.js'
import { aircraftShadow } from './shadows.js'

// The editor uses positive northings. Conversion to WebGL (-Z north) happens here.
const TAU = Math.PI * 2
const tint = new T.Color(),
  q = new T.Quaternion(),
  matrix = new T.Matrix4(),
  pos = new T.Vector3(),
  scale = new T.Vector3()
const yAxis = new T.Vector3(0, 1, 0),
  orient = new T.Euler(0, 0, 0, 'YXZ')
const geo = {
  box: new T.BoxGeometry(1, 1, 1),
  tube: new T.CylinderGeometry(1, 1, 1, 10),
  mast: new T.CylinderGeometry(0.33, 1, 1, 8),
  cone: new T.CylinderGeometry(0.02, 1, 1, 12),
  taper: new T.CylinderGeometry(0.81, 1, 1, 18),
  roof: new T.CylinderGeometry(0.01, 1, 1, 4, 1, false, Math.PI * 0.25),
  ball: new T.SphereGeometry(1, 12, 8),
  rock: new T.DodecahedronGeometry(1, 0),
}
const chalk = 0xfff0d7,
  cream = 0xfff8ec,
  brick = 0xc0492b,
  red = 0xe04428,
  steel = 0x465465,
  ink = 0x243849,
  timber = 0x9f724d,
  white = 0xfafafa
const pigments = [chalk, cream, 0xecc88d, 0xcba078, 0xe8a57e, 0xffd798, 0xf5dfc2]
const roofs = [0xb44824, 0xad4932, 0xdf7750, 0xec6d33, 0xdd4d26, 0xc65e36, 0x71463f, 0x675e55]
const choose = (rng, arr) => arr[Math.floor(rng() * arr.length)]
const vector = new T.Vector3()

class Cluster {
  constructor(scene, material, range = 4900) {
    this.scene = scene
    this.material = material
    this.range = range
    this.batches = {}
    this.objects = []
  }
  instance(kind, color) {
    const list = (this.batches[kind] ??= [])
    matrix.compose(pos, q, scale)
    list.push(...matrix.elements, (color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255)
  }
  part(kind, x, n, y, width, depth, height, color, turn = 0, roll = 0, pitch = 0) {
    pos.set(x, y, -n)
    scale.set(width, height, depth)
    q.setFromEuler(orient.set(pitch, turn, roll, 'YXZ'))
    this.instance(kind, color)
  }
  box(x, n, y, w, d, h, c, a = 0, roll = 0, pitch = 0) {
    this.part('box', x, n, y, w, d, h, c, a, roll, pitch)
  }
  cylinder(x, n, bottom, top, r, c, kind = 'tube') {
    this.part(kind, x, n, (top + bottom) / 2, r, r, top - bottom, c)
  }
  rod(x, n, y, X, N, Y, r, c, kind = 'tube') {
    pos.set((x + X) / 2, (y + Y) / 2, -(n + N) / 2)
    vector.set(X - x, Y - y, n - N)
    scale.set(r, vector.length(), r)
    q.setFromUnitVectors(yAxis, vector.normalize())
    this.instance(kind, c)
  }
  finish() {
    this.center = new T.Vector3()
    const bounds = new T.Box3()
    for (const [kind, d] of Object.entries(this.batches)) {
      const mesh = new T.InstancedMesh(geo[kind], this.material, d.length / 19)
      for (let j = 0, k = 0; j < d.length; j += 19, k++) {
        mesh.setMatrixAt(k, matrix.fromArray(d, j))
        mesh.setColorAt(k, tint.setRGB(d[j + 16], d[j + 17], d[j + 18]))
      }
      mesh.computeBoundingBox()
      bounds.union(mesh.boundingBox)
      mesh.renderOrder = 0
      if (this.range < 1800) mesh.layers.set(1)
      else mesh.layers.enable(2)
      this.scene.add(mesh)
      this.objects.push(mesh)
    }
    bounds.getCenter(this.center)
    this.bounds = bounds
    this.batches = null
    return this
  }
  cull(p) {
    const visible = this.bounds.distanceToPoint(p) < this.range
    for (const child of this.objects) child.visible = visible
  }
}

function suspension(b, detail, hit, motion) {
  const { x: x0, n, h, pitch, west, east } = crossing
  const half = 367,
    peak = 205,
    length = half * 2
  const pylon = 0xe94828,
    shade = 0x9b3024
  const models = b.models
  motion.road(x0, n, h + 0.02, 1496)
  tunnel(models, hit, west, n, h, Math.PI)
  tunnel(models, hit, east, n, h, 0)
  // The deck, main beams and underdeck are true 15.29 m structural bays.
  // Leave the central channel open under the bridge.
  for (let i = -49; i <= 49; i++) {
    const x = x0 + (i + 0.5) * pitch
    models?.add('Truss', x, n, h, 0, pylon, 1, 1, 1, 198, 742, 5300)
    if (x > west && x < east && i % 3 === 0 && Math.abs(Math.abs(i) - 24) > 0) {
      models?.add('Lantern', x, n, h, 0, pylon, 1, 1, 1, 176, 835, 2550)
      hit.cylinder(x, n, h, h + 9.62, 0.16)
    }
  }
  hit.box(x0, n, h - 1.6, h, length + pitch, 12)
  hit.box(x0, n, h, h + 0.61, length, 0.562)
  for (const s of [-1, 1]) {
    hit.box(x0, n + s * 11.74, h - 6, h + 1.41, length, 1.14)
    hit.box(x0, n + s * 10.48, h, h + 0.88, length, 0.21)
    const at = x0 + s * half
    models?.add('Foundry', at, n, 0, 0, pylon, 1, 1, 1, 445, 1388, 6800)
    hit.box(at, n, 0, 13.2, 17.4, 31.42)
    hit.box(at, n, 13.2, 51.83, 6.6, 22.87)
    for (const sign of [-1, 1]) {
      const along = n + sign * 17
      hit.box(at, along, 0, 206, 6, 5.436)
      hit.box(at, along, 206, 211, 4.946, 4.5)
      b.rod(at - 9.83, n + sign * 11.42, 201.1, at + 9.83, n + sign * 11.42, 201.1, 1.227, shade)
    }
    for (let i = 0; i < 5; i++) {
      const level = 69 + i * 31
      hit.box(at, n, level - 2.5, level + 2.5, 5, 16)
      if (i < 4)
        for (const d of [-1, 1])
          hit.cable(at, n + d * 13, level + 1.74, at, n - d * 13, level + 29.24, 1.013, 'structure')
    }
    for (let i = 1; i <= 3; i++) {
      const end = x0 + s * (half + i * 86)
      b.box(end, n, 45.544, 12, 23.7, 5.86, 0xb7af9f)
      b.box(end, n, 47.51, 13.1, 24.125, 1.21, cream)
      b.box(end, n, 43.32, 11.316, 20.78, 1.9, 0x897d6a)
      for (const q of [-1, 1]) {
        b.cylinder(end, n + q * 7, -8, 44, 4.442, 0xaaa593, 'taper')
        b.cylinder(end, n + q * 7, -3, 6.2, 6.821, 0x746e64)
        b.cylinder(end, n + q * 7, 6.2, 7.13, 7.1, 0xc0b89d)
        hit.cylinder(end, n + q * 7, 0, 45, 4.46)
      }
      hit.box(end, n, 43, 49, 6.57, 12.02)
    }
    const z = n + 11.44 * s
    function sag(x) {
      const u = Math.abs(x) / half
      return u <= 1 ? 69 + (peak - 69) * u * u : 57 + (peak - 57) * (2 - u) ** 2
    }
    for (let i = -48; i < 48; i++) {
      const x = x0 + pitch * i,
        X = x + pitch,
        y = sag(x - x0),
        Y = sag(X - x0)
      b.rod(x, z, y, X, z, Y, 0.805, pylon)
      detail.rod(x, z + s * 0.651, y + 0.38, X, z + s * 0.651, Y + 0.38, 0.127, 0xff7840)
      detail.rod(x, z, y + 1.335, X, z, Y + 1.335, 0.078, ink)
      hit.cable(x, z, y, X, z, Y, 0.81)
      for (const side of [-1, 1]) {
        const xx = x + side * 0.321
        b.rod(xx, z, y, xx, z, h - 0.14, 0.138, shade)
        detail.cylinder(xx, z, h + 0.26, h + 1.643, 0.221, steel)
        hit.cylinder(xx, z, h, y, 0.154, 'cable')
      }
      b.rod(x - 0.641, z, sag(x - x0 - 0.641), x + 0.641, z, sag(x - x0 + 0.641), 1.019, shade)
      detail.cylinder(x, z, y - 0.69, y + 1.361, 0.138, ink)
      detail.box(x, z, h + 0.396, 1.51, 0.946, 0.606, pylon)
    }
  }
}

function lighthouse(b, f, x, n, y, k, hit) {
  b.models?.add('Faro', x, n, y, 0, cream, k, k, k, 241, 691, 6120)
  hit.cylinder(x, n, y - 5, y + 4.4 * k, 10.94 * k)
  for (let i = 0; i < 6; i++)
    hit.cylinder(x, n, y + (4 + i * 6.3) * k, y + (10.3 + i * 6.3) * k, (7.36 - i * 0.52) * k)
  hit.cylinder(x, n, y + 41 * k, y + 45.34 * k, 6.43 * k)
  hit.cylinder(x, n, y + 45 * k, y + 52.33 * k, 4.23 * k)
  hit.cylinder(x, n, y + 52 * k, y + 56.47 * k, 2.426 * k)
  hit.cylinder(x, n, y + 56.45 * k, y + 60 * k, 0.33 * k)
}

const homes = ['Casa', 'Corte', 'Villa', 'Mercato', 'Riviera', 'Loggia']
const squares = [
  [469, 568],
  [-433, 1741],
  [-1079, 3574],
  [673, 5824],
  [-1021, 14959],
  [-525, 19625],
]
const inSquare = (x, n) => squares.some(([a, b]) => Math.abs(a + 12 - x) < 30 && Math.abs(b - n) < 18)

function frontage(b, map, hit, block, rng, x, n, a, space, occupied) {
  if (inSquare(x, n)) return
  const c = Math.cos(a),
    s = Math.sin(a)
  function point(dx, dn) {
    const X = x + dx * c - dn * s,
      N = n + dx * s + dn * c
    return [X, N, map.height(X, -N)]
  }
  function plant(dx, dn, kind, h) {
    const [X, N, y] = point(dx, dn)
    if (y < 2 || Math.abs(map.height(X + 2, -N - 1) - y) > 1.65) return
    b.garden.trees.push({ x: X, z: -N, y, h, kind, tint: rng() })
  }
  function lamp(dx) {
    const [X, N, y] = point(dx, 3.015 - space)
    if (y > 1.91) b.models?.add('Piazza', X, N, y + 0.285, a, cream, 1, 1, 1, 94, 302, 881)
  }
  function hedge(dx, dn) {
    const [X, N, y] = point(dx, dn)
    if (y > 2.91) b.models?.add('Orto', X, N, y - 0.063, a, cream, 1, 1, 1, 67, 276, 971)
  }
  if (occupied) {
    const o = rng()
    if (o > 0.69) lamp(5.456)
    if (o < 0.34) hedge(-3.74, 4.173 - space)
    if (o > 0.68 && o < 0.937) plant(-5.41, 4.106 - space, 2, 6.51 + 4.486 * rng())
    return
  }
  const [X, N, H] = point(0, 6.846 - space)
  const delta = Math.max(
    Math.abs(point(-4, 3.46 - space)[2] - H),
    Math.abs(point(4, 3.46 - space)[2] - H),
    Math.abs(point(4, 9.82 - space)[2] - H),
  )
  const choice = rng()
  if (choice < 0.619 && delta < 1.261 && H > 3.619) {
    const lounge = choice < 0.288
    const base = H + 0.226 + delta * 0.279
    block.plots.push({ x: X, n: N, r: 5.4 })
    if (lounge) {
      b.models?.add(
        'Tavola',
        X,
        N,
        base,
        a,
        choose(rng, [0xc3412e, 0x24a4b4, 0xe68c26, 0x376943]),
        1,
        1,
        1,
        109,
        312,
        948,
      )
      hit.box(X, N, base - 3.1, base + 0.43, 5.41, 3.088, a)
      for (const side of [-1, 1]) {
        const [u, v] = point(2.466 * side, 6.846 - space)
        hit.cylinder(u, v, base + 2.318, base + 3.156, 1.96, 'canopy')
      }
      hedge(0, 2.1)
      plant(-3.896, 2.438, 3, 9 + 4 * rng())
    } else {
      b.models?.add('Bay', X, N, base, a, white, 1, 1, 1, 63, 230, 985)
      hit.box(X, N, base - 3.2, base + 0.168, 3.931, 3.296, a)
      for (const sign of [-1, 1]) {
        const [u, v] = point(sign * 1.654, 6.509 - space)
        const index = Math.floor(rng() * 2.58)
        b.models?.add(
          ['Comet', 'Roamer', 'Ferry'][index],
          u,
          v,
          base + 0.016,
          a + (rng() > 0.52 ? Math.PI : 0),
          choose(rng, roadPaints),
          1,
          1,
          1,
          74,
          236,
          947,
        )
        hit.box(u, v, base, base + [1.44, 1.88, 2.44][index], 0.994, [2.32, 2.38, 2.57][index], a, 'vehicle')
      }
      plant(4.899, -3.844, 2, 11.29)
      hedge(-1.847, 1.304)
    }
    lamp(-5.72)
    return
  }
  plant(-2.506, 2.02, rng() < 0.57 ? 1 : 3, 11.4 + 3.12 * rng())
  plant(3.471, -2.131, 2, 10.48 + 4 * rng())
  if (rng() < 0.471) plant(-4.011, -4.131, 2, 10.11 + 3 * rng())
  if (choice < 0.84) {
    hedge(-1.87, 4.71 - space)
    hedge(2.04, 4.71 - space)
    lamp(5.32)
  }
}
function house(b, x, n, y, w, d, h, color, top, a) {
  const level = Math.min(2, Math.max(0, Math.round((h - 5) / 3.79)))
  const model = homes[2 * level + (top % 2)]
  b.models?.add(model, x, n, y, a, color, w / 11.6, d / 9.7, h / (5 + level * 3.79), 83, 304, 4320)
}

function village(b, f, map, x0, n0, columns, rows, angle, seed, hit, density = 1) {
  const rng = random(seed)
  const paving = b.models ? lanes(b, map, b.paving, x0, n0, angle) : null
  const block = b.garden.register(x0, n0, angle, columns, rows)
  const garden = random(seed * 293 + 67)
  const street = paving?.street ?? (() => {})
  for (let j = 1; j < rows; j += 2)
    street(-columns * 9.85, (j - 0.5 - rows / 2) * 18.5, (columns - 1) * 19.7, angle)
  for (let i = 1; i < columns; i += 3)
    street((i - 0.5 - columns / 2) * 19.7, -rows * 9.25, (rows - 1) * 18.5, angle + Math.PI * 0.5)
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const u =
        (i - columns / 2) * 19.7 + (rng() - 0.5) * 0.63 + (i % 3 === 0 ? -0.69 : i % 3 === 1 ? 0.69 : 0)
      const extra = (rng() - 0.5) * 0.564 + 1.414
      const v = (j - rows / 2) * 18.5 + (j % 2 ? 1 : -1) * extra
      const x = x0 + u * Math.cos(angle) - v * Math.sin(angle),
        n = n0 + u * Math.sin(angle) + v * Math.cos(angle)
      const y = map.height(x, -n)
      if (y < 2 || Math.abs(map.height(x - 7, -n + 4) - map.height(x + 7, -n - 4)) > 7.5) continue
      const direction = angle + (j % 2 ? 0 : Math.PI)
      if (rng() > density) {
        if (garden() < 0.827) frontage(b, map, hit, block, garden, x, n, direction, 9.25 + extra, false)
        continue
      }
      const w = 9 + rng() * 4.55,
        d = 8 + rng() * 3.59,
        h = 5 + Math.floor(rng() * 3) * 3.79
      const color = choose(rng, pigments),
        roof = choose(rng, roofs),
        facing = angle + (rng() - 0.5) * 0.086 + (j % 2 ? 0 : Math.PI)
      if (inSquare(x, n)) continue
      const step = map.height(x + Math.sin(facing) * (d * 0.5 + 1), -n + Math.cos(facing) * (d * 0.5 + 1))
      const base = Math.max(y - 0.427, Math.min(y + 1.6, step))
      house(b, x, n, base, w, d, h, color, roof, facing)
      block.plots.push({ x, n, r: Math.min(w, d) * 0.51 })
      frontage(b, map, hit, block, garden, x, n, direction, 9.25 + extra, true)
      paving?.doorstep(x, n, base, d, facing, 9.25 + extra)
      hit.box(x, n, base - 6, base + h + 1.84, w * 0.51, d * 0.51, facing)
    }
  for (const [x, n] of squares)
    if (Math.hypot(x - x0, n - n0) < 152) paving?.plaza(x + 12, n, map.height(x, -n) - 0.42, 43, 23)
  paving?.finish()
}

function campanile(b, f, x, n, y, h, hit) {
  const scale = h / 34
  b.models?.add('Belfry', x, n, y, 0, 0xffd69a, 1, 1, scale, 194, 762, 5200)
  b.models?.add('Chapel', x + 18, n, y, 0, 0xffe8c1, 1, 1, scale, 199, 768, 5200)
  hit.box(x, n, y - 5, y + h, 5.51, 5.51)
  for (let i = 0; i < 5; i++) {
    const r = 6.01 - i * 1.12
    hit.box(x, n, y + (34 + i * 3.4) * scale, y + (37.4 + i * 3.4) * scale, r, r)
  }
  hit.cylinder(x, n, y + 49 * scale, y + 54.33 * scale, 0.361)
  hit.box(x + 18, n, y - 5, y + 18.47 * scale, 12.67, 7.575)
}

function sailboat(hit, b, f, x, n, size, angle, color, moored = false) {
  const hint = Math.abs(Math.round(x * 117 + n * 373)) % 10
  const type =
    x === 66 || x === -164
      ? 'Sirocco'
      : x === 157
        ? 'Duo'
        : x === 205 || x === -97
          ? 'Targa'
          : hint < 3
            ? 'Targa'
            : hint < 5
              ? 'Duo'
              : 'Sirocco'
  const yacht = type === 'Targa',
    cat = type === 'Duo'
  if (yacht && color === cream) color = 0x173f55
  if (cat && color === cream) color = 0x14a9bf
  b.models?.vessel(type, x, n, size, angle, color, moored)
  const beam = (cat ? 3.48 : yacht ? 2.54 : 2.185) * size
  hit.box(x, n, 0, (yacht ? 2.29 : 2.047) * size, beam, (yacht ? 7.51 : 6.62) * size, angle, 'boat')
  hit.box(
    x,
    n,
    size * 1.41,
    size * (yacht ? 5.15 : cat ? 3.2 : 2.8),
    size * (cat ? 2.21 : yacht ? 1.937 : 1.393),
    size * (yacht ? 4.4 : 2.31),
    angle,
    'boat',
  )
  if (yacht) return
  hit.cylinder(x, n, 0, (cat ? 19.58 : 21.3) * size, 0.17 * size, 'boat')
  for (let k = 0; k < 6; k++) {
    const c = 1 - (k + 0.5) / 6
    for (const sign of [-1, 1]) {
      const lateral = sign * size * (0.15 + 0.802 * c)
      const mid = -sign * 3.06 * c * size
      hit.box(
        x + lateral * Math.cos(angle) + mid * Math.sin(angle),
        n + lateral * Math.sin(angle) - mid * Math.cos(angle),
        (3.27 + k * (cat ? 2.47 : 2.76)) * size,
        (3.27 + (k + 1) * (cat ? 2.47 : 2.76)) * size,
        0.42 * size,
        3.15 * c * size,
        angle,
        'sail',
      )
    }
  }
}

function buildMarina(hit, b, f, map, x, n, angle) {
  const rng = random(Math.abs(n * 4))
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const pt = (X, N) => [x + c * X - s * N, n + c * N + s * X]
  b.box(x, n, 1.41, 168, 5, 2.21, timber, angle)
  b.box(x, n, 2.63, 169, 5, 0.3, 0xecc784, angle)
  const member = (u, v, z, w, d, h, c) => f.box(...pt(u, v), z, w, d, h, c, angle)
  for (let i = 0; i < 96; i++) {
    const u = -83.85 + i * 1.756
    member(u, 0, 2.805, 0.091, 5, 0.029, 0x95623c)
    if (i % 4 === 0) {
      for (const sign of [-1, 1]) {
        f.cylinder(...pt(u, 2.393 * sign), -0.78, 3.341, 0.239, timber)
        f.cylinder(...pt(u, 2.393 * sign), 3.29, 3.511, 0.288, white)
      }
    }
    if (i % 12 === 0) {
      f.cylinder(...pt(u, 1.93), 2.635, 6.928, 0.109, ink)
      f.cylinder(...pt(u, 1.93), 6.429, 7.131, 0.34, 0xffe6a1)
      f.cylinder(...pt(u, 1.93), 7.14, 7.536, 0.483, ink, 'cone')
      member(u, 1.719, 3.118, 1.828, 0.686, 0.68, 0x8c4e35)
      member(u, 1.765, 3.53, 1.92, 0.764, 0.154, timber)
    }
  }
  hit.box(x, n, 0, 2.8, 84, 2.5, angle)
  // Walk the actual shoreline for each jetty. A pile-supported walkway should
  // meet the bank, even when the height field changes along the harbour.
  for (const u of [-48, 0, 48]) {
    let len = 3
    while (len < 60) {
      const [px, pn] = pt(u, len)
      if (map.height(px, -pn) > 2.79) break
      len += 0.5
    }
    b.box(...pt(u, len / 2), 2.235, 4.51, len, 1.077, timber, angle)
    hit.box(...pt(u, len / 2), 0, 2.788, 2.25, len / 2, angle)
    const steps = Math.ceil(len / 0.717)
    for (let i = 0; i < steps; i++) {
      const v = (len / steps) * (i + 0.5)
      member(u, v, 2.748, 4.59, len / steps - 0.018, 0.057, i % 3 ? 0xda9861 : 0xefba81)
      if (v < 2.5 || i % 3 !== 0) continue
      for (const sign of [-1, 1]) f.cylinder(...pt(u + sign * 2.186, v), -0.61, 3.862, 0.114, ink)
    }
    for (const sign of [-1, 1]) {
      member(u + 2.18 * sign, 1.25 + len / 2, 3.85, 0.181, len - 2.5, 0.129, 0xecc78d)
      member(u + 2.18 * sign, 1.25 + len / 2, 3.39, 0.068, len - 2.5, 0.09, ink)
    }
  }
  for (let j = 0; j < 7; j++) {
    const u = j * 24 - 72
    b.box(...pt(u, -15), 1.344, 2, 33, 1.26, timber, angle)
    for (let k = 0; k < 29; k++)
      member(u, -0.75 - 1.071 * k, 1.995, 2.019, 1.038, 0.112, k % 3 ? 0xc68a58 : 0xc58548)
    hit.box(...pt(u, -15), 0, 2, 1, 16.5, angle)
    for (let i = 0; i < 4; i++) f.cylinder(...pt(u, -9 * i), -1, 2.45, 0.49, ink)
    const p = pt(u + 7.86, -13 - 6 * rng())
    if (map.height(p[0], -p[1]) < -1)
      sailboat(
        hit,
        b,
        f,
        ...p,
        0.63 + rng() * 0.52,
        angle + 0.026,
        choose(rng, [chalk, 0x374b7d, 0xc65839]),
        true,
      )
  }
}

function turbine(b, x, n, y, h, hit, rotor) {
  b.cylinder(x, n, y - 4, y + h, 3.19, white, 'mast')
  b.box(x, n + 2, y + h, 5, 10, 5, white)
  b.cylinder(x, n + 5, y + h + 2, y + h + 3.8, 0.72, red)
  rotor(x, n - 4, y + h, h * 0.486)
  hit.cylinder(x, n, y - 4, y + h + 2, 3.3)
}

function viaduct(b, f, map, center, north, y, span, arches, angle, hit, motion, index) {
  const len = span * arches
  const p = (t, k = 0) => [
    center + Math.cos(angle) * t - Math.sin(angle) * k,
    north + Math.sin(angle) * t + Math.cos(angle) * k,
  ]
  const stone = 0xc3b19c
  hit.box(center, north, y - 2.17, y + 4.83, len * 0.5, 7.636, angle)
  motion.rail(center, north, y + 4.83, len, angle, index)
  for (const s of [-1, 1]) {
    f.box(...p(0, s * 7.63), y + 5.33, len, 0.36, 0.33, steel, angle)
    f.box(...p(0, s * 7.63), y + 6.01, len, 0.26, 0.27, steel, angle)
    for (let i = 0; i < len; i += 6)
      f.box(...p(i - len / 2, s * 7.63), y + 5.17, 0.23, 0.26, 1.93, steel, angle)
    let entrance = 0
    for (let t = 12; t < len * 0.5; t += 1.2) {
      // Check the whole carriageway. A hillside can intersect the outer
      // track several metres ahead of the centre line on a skew crossing.
      if (
        [-6, -3, 0, 3, 6].some((v) => {
          const [tx, tn] = p(t * s, v)
          return map.height(tx, -tn) > y + 3.83
        })
      ) {
        entrance = t - 19.7
        break
      }
    }
    if (entrance > 0) tunnel(b.models, hit, ...p(entrance * s), y + 4.83, angle + (s > 0 ? 0 : Math.PI), true)
  }
  for (let i = 0; i <= arches; i++) {
    const x = -len * 0.5 + span * i
    const [cx, cn] = p(x)
    const ground = map.ground(cx, -cn) - 24
    if (ground <= y) {
      b.models?.add(
        'Pier',
        cx,
        cn,
        y,
        angle,
        stone,
        span / 85,
        1,
        Math.max(1, (y - ground) / 105),
        186,
        672,
        4130,
      )
      hit.box(cx, cn, ground, y + 4, (7.591 * span) / 85, 7.02, angle)
    }
    if (i === arches) break
    const mid = x + span * 0.5
    b.models?.add('Arcade', ...p(mid), y, angle, stone, span / 85, 1, 1, 229, 751, 4470)
    for (const sign of [-1, 1]) {
      hit.cylinder(...p(mid, 6.889 * sign), y + 4.42, y + 12.54, 0.18)
      hit.cable(...p(x, 3.53 * sign), y + 11.94, ...p(x + span, 3.53 * sign), y + 11.94, 0.054)
    }
    for (let j = 0; j < 27; j++) {
      const progress = (j + 0.5) / 27
      const t = x + span * progress
      const u = ((progress - 0.5) * 85) / 35.21
      const rise = 30.31 - 25.279 * Math.sqrt(Math.max(0, 1 - u * u))
      hit.box(...p(t), y - rise - 0.226, y + 4.41, span / 54 + 0.015, 6.907, angle)
    }
  }
}

function observatory(b, f, x, n, y, hit, k) {
  const turn = n * 0.38
  const p = (r, t = 0) => [x + Math.sin(turn + t) * r * k, n + Math.cos(turn + t) * r * k]
  const mast = (a, d, r, color, shape) => b.cylinder(x, n, y + a * k, y + d * k, r * k, color, shape)
  // Each dome sits on a surveyed ridge. The plinth extends into the rock on the lower side.
  mast(-111, 4, 50, 0x897e70, 'taper')
  mast(4, 6, 42, 0xd3c4b8)
  mast(6, 29, 30, chalk)
  mast(10, 12, 30.52, 0xc35327)
  mast(19, 24, 30.62, ink)
  mast(24, 25, 32.4, white)
  mast(29, 31, 31.43, steel)
  b.part('ball', x, n, y + 30 * k, 30 * k, 30 * k, 30 * k, 0xcbd6de)
  // The slot and telescope rotate around the crown with each site's azimuth.
  b.box(x, n, y + 55 * k, 10 * k, 38 * k, 6 * k, ink, -turn)
  b.rod(...p(6), y + 46 * k, ...p(28), y + 77 * k, 4.8 * k, steel)
  b.rod(...p(25), y + 72.77 * k, ...p(28.3), y + 77.45 * k, 5.51 * k, white)
  b.rod(...p(28.3), y + 77.45 * k, ...p(28.64), y + 77.91 * k, 4.76 * k, ink)
  for (let i = 0; i < 30; i++) {
    const a = (TAU * i) / 30
    f.cylinder(...p(37, a), y + 6 * k, y + 9 * k, 0.28 * k, steel)
    f.rod(...p(37, a), y + 9 * k, ...p(37, a + TAU / 30), y + 9 * k, 0.23 * k, steel)
    f.cylinder(...p(30.58, a), y + 17 * k, y + 28 * k, 0.62 * k, white)
    if (i % 3 === 0) f.cylinder(...p(21, a), y + 49 * k, y + 52.68 * k, 0.39 * k, ink)
  }
  b.cylinder(...p(34, 2), y + 6 * k, y + 44 * k, 0.61 * k, white)
  b.cylinder(...p(34, 2), y + 44 * k, y + 46 * k, 1 * k, red)
  hit.cylinder(x, n, y - 107 * k, y + 8 * k, 44 * k)
  hit.cylinder(x, n, y + 5 * k, y + 64 * k, 31 * k)
}

function airport(b, f, hit) {
  const { x, north: n, length: l, elevation: y, waterX } = field
  const mid = n + l * 0.5
  const rng = random(8269)
  for (let i = 0; i < 4; i++) {
    const light = x - 42 - i * 6
    f.box(light, n + 160, y + 0.42, 1.53, 0.81, 0.82, ink)
    f.box(light, n + 160, y + 0.86, 1.76, 0.94, 0.34, white)
  }
  // Reclaimed strip with a concrete rim, loose wave breaks and service lights.
  b.box(x + 30, mid, -3.1, 272, l + 80, 14.2, 0x927c65)
  const stone = [0x675f57, 0x897665, 0x927e67, 0x82766c, 0x4d5651, 0x9d8c74]
  function riprap(px, pn, dx, dn) {
    for (let i = 0; i < 2; i++) {
      const gap = rng() * 4 + i * 4
      b.part(
        'rock',
        px + dx * gap,
        pn + dn * gap,
        (i ? -0.65 : 1.04) + rng() * 0.7,
        2.4 + rng() * 3.2,
        3.8 + rng() * 3,
        2.4 + rng() * 1.34,
        choose(rng, stone),
        rng() * TAU,
        rng() * 0.49,
        rng() * 0.42,
      )
    }
  }
  for (const s of [-1, 1]) {
    const rim = x + 30 + s * 136
    const end = mid + s * (l * 0.5 + 40)
    b.box(rim, mid, 2.54, 0.9, l + 81, 3.41, 0xb0a192)
    b.box(x + 30, end, 2.54, 272, 0.9, 3.41, 0xb0a192)
    for (let i = 0; i <= l + 80; i += 5.12) riprap(rim, n - 40 + i, s, 0)
    for (let i = -106; i < 166; i += 5.12) riprap(x + i, end, 0, s)
    for (let j = 0; j <= 41; j++) {
      const px = x + s * 29.4,
        pn = n + 8 + j * 32.1
      f.box(px, pn, y + 0.138, 0.42, 0.42, 0.28, ink)
      f.box(px, pn, y + 0.386, 0.68, 0.68, 0.24, j < 2 ? 0x51f9a4 : j > 39 ? 0xff5843 : 0xffe684)
      if (j % 2 === 0) {
        const buoy = waterX + s * 39
        b.cylinder(buoy, pn, 0, 0.68, 1.48, 0xfbbb2a, 'taper')
        b.cylinder(buoy, pn, 0.68, 2.67, 0.56, j < 6 ? red : chalk)
        b.cylinder(buoy, pn, 2.67, 2.98, 0.73, ink)
        f.cylinder(buoy, pn, 2.98, 3.42, 0.34, 0xffd854)
      }
    }
    for (let j = 0; j < 6; j++) {
      f.box(x + s * (13 + j * 2.7), n + 1, y + 0.14, 1.31, 0.86, 0.27, 0x66ff99)
      f.box(x + s * (13 + j * 2.7), n + l - 1, y + 0.14, 1.31, 0.86, 0.27, 0xff5036)
    }
  }
  for (let i = 0; i < 9; i++) {
    if (i === 4) continue
    const pn = n + 163 + i * 124
    const tall = i === 1 || i === 6 || i === 7
    const roof = tall ? 19 : 13
    const half = tall ? 45 : 33
    const col = [0x386390, 0xb6442d, 0x3c6677, 0x33557e, 0x39464d, 0x3a6e82, 0x2a608b, 0x7d4637, 0x5d6370][i]
    b.models?.add('Hangar', x + 127, pn, y, 0, col, 1, half / 33, roof / 13, 232, 564, 4720)
    hit.box(x + 127, pn, y, y + roof + 3, 26, half)
    if (i % 3 !== 1) {
      // A fuel bowser on the service apron.
      const tx = x + 89,
        tn = pn - 16
      b.models?.add(
        'Bowser',
        tx,
        tn,
        y,
        i % 2 ? Math.PI : 0,
        i === 5 ? 0xd64527 : 0xffae22,
        1,
        1,
        1,
        117,
        356,
        1950,
      )
      hit.box(tx, tn, y, y + 3.717, 1.457, 4.41, 0, 'vehicle')
    }
  }
  const tower = x + 116
  b.models?.add('Control', tower, mid, y, 0, 0x296383, 1, 1, 1, 264, 841, 4710)
  hit.box(tower, mid, y + 9, y + 33, 6.35, 6.35)
  hit.box(tower, mid, y + 32.95, y + 43.26, 12.41, 12.41)
  hit.cylinder(tower, mid, y + 43, y + 56.45, 0.392)
  hit.cylinder(tower + 5.821, mid + 4.871, y + 43, y + 47.943, 2.481)
  hit.box(tower + 9, mid, y, y + 10, 18, 35)
  for (const i of [253, 535, 936, 1199]) {
    const pn = n + i
    b.cylinder(x - 77, pn, y, y + 9, 0.224, white)
    for (let j = 0; j < 5; j++) {
      const a = j * 1.35,
        c = a + 1.35
      b.rod(
        x - 77 + a,
        pn - a * 0.55,
        y + 9 - a * 0.26,
        x - 77 + c,
        pn - c * 0.55,
        y + 9 - c * 0.26,
        0.965 - 0.11 * j,
        j % 2 ? white : red,
        'taper',
      )
    }
    b.box(x - 77, pn, y + 0.75, 2.76, 2.76, 1.53, ink)
  }
}

function buildBalloon(hit, b, x, n, y, size, c) {
  hit.box(x, n, y - 2 * size, y + 3 * size, 2.5 * size, 2.5 * size)
  hit.cylinder(x, n, y + 11 * size, y + 19 * size, 7 * size, 'sail')
  hit.cylinder(x, n, y + 19 * size, y + 41 * size, 12 * size, 'sail')
  b.box(x, n, y, 5 * size, 5 * size, 4 * size, timber)
  for (let i = 0; i < 4; i++) {
    const t = (TAU * i) / 4
    b.rod(
      x + Math.sin(t) * 2 * size,
      n + Math.cos(t) * 2 * size,
      y,
      x + Math.sin(t) * 5 * size,
      n + Math.cos(t) * 5 * size,
      y + 14 * size,
      0.138 * size,
      ink,
    )
  }
  for (let i = 0; i < 12; i++) {
    const t = (TAU * i) / 12
    const px = x + Math.sin(t) * 6 * size,
      pn = n + Math.cos(t) * 6 * size
    b.part('ball', px, pn, y + 29 * size, 4.14 * size, 8.324 * size, 15.21 * size, i % 3 ? c : chalk, t)
    b.rod(x, n, y + 10 * size, px, pn, y + 28 * size, 5.87 * size, i % 3 ? c : chalk, 'taper')
  }
}

export function scenery(scene, u, map, kit) {
  const clusters = [],
    rotors = []
  const { hit, collision } = solids()
  const garden = gardens(collision)
  const material = new T.ShaderMaterial({
    uniforms: u,
    vertexShader:
      common +
      `
    varying vec3 colorValue,world;
    void main() {
      mat4 obj=modelMatrix*instanceMatrix;
      world=(obj*vec4(position,1.)).xyz;
      vec3 n=normalize(mat3(obj)*normal);
      float shade=texture2D(uSunlight,chart(world)).r;
      colorValue=lit(instanceColor,n,shade)*1.063;
      if(uTwilight>.12 && instanceColor.b<.41 && instanceColor.r<.23){
        float windows=step(.51,fract(sin(dot(floor(obj[3].xz),vec2(.127,.321)))*982.21));
        colorValue+=vec3(1.,.693,.272)*uTwilight*windows;
      }
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader:
      common +
      aircraftShadow +
      `
    uniform bool uCasting;
    uniform highp sampler2D uRelief;
    varying vec3 colorValue,world;
    void main(){
      if(world.y<-.01) discard;
      if(uCasting && world.y<texture2D(uRelief,chart(world)).r-.81)discard;
      gl_FragColor=vec4(atmosphere(incidentLight(colorValue,world)*aircraftShade(world),world),1.);
    }`,
  })
  const models = coastalModels(scene, u, kit)
  const paving = pavingMaterial(u)
  const motion = transit(scene, models, hit)
  function district(build, range) {
    const b = new Cluster(scene, material, range)
    const f = new Cluster(scene, material, 1360)
    b.models = models
    b.paving = paving
    b.garden = garden
    build(b, f)
    clusters.push(b.finish(), f.finish())
  }
  const h = (x, n) => map.ground(x, -n)
  const beacon = (b, f, x, n, k) => lighthouse(b, f, x, n, h(x, n), k, hit)
  const boat = sailboat.bind(null, hit)
  const balloon = buildBalloon.bind(null, hit)
  const marina = buildMarina.bind(null, hit)
  district((b, f) => {
    suspension(b, f, hit, motion)
    beacon(b, f, -304, 468, 1.12)
    house(b, -327, 448, h(-327, 448), 24, 13, 9, cream, brick, 0.21)
    house(b, -332, 479, h(-332, 479), 17, 12, 7, cream, brick, -0.22)
    house(b, -274, 485, h(-274, 485), 12, 8, 5, chalk, brick, 0.31)
    b.box(-268, 412, 1.145, 9, 67, 2.3, timber, 0.285)
    village(b, f, map, 493, 505, 15, 13, -0.237, 8254, hit, 0.78)
    campanile(b, f, 469, 568, h(469, 568), 34, hit)
    marina(b, f, map, 350, 441, -0.91)
    boat(b, f, -164, 289, 1.4, -0.54, 0xe53e22)
    boat(b, f, 205, 345, 1.21, 0.79, cream)
    boat(b, f, 157, 301, 0.96, 0.78, 0x2d699c)
    boat(b, f, -95, 672, 1.42, 0.51, white)
    boat(b, f, 376, 865, 1.08, -1.32, red)
    boat(b, f, 66, 143, 1.0, 0.07, cream)
    boat(b, f, -97, 177, 1.1, -0.28, cream)
  })
  district((b, f) => {
    village(b, f, map, -468, 1658, 17, 14, 0.32, 375, hit, 0.68)
    village(b, f, map, 812, 1932, 9, 19, 0.49, 258, hit, 0.57)
    campanile(b, f, -433, 1741, h(-433, 1741), 31, hit)
    beacon(b, f, -101, 1684, 0.74)
    marina(b, f, map, -287, 1504, 0.234)
    for (const [x, n] of [
      [443, 1892],
      [165, 2047],
      [308, 2185],
      [-307, 2325],
      [-633, 2814],
    ])
      boat(b, f, x, n, 1.46, 1.44, 0xef9445)
    balloon(b, -701, 2196, 246, 1.01, 0xd6462b)
    balloon(b, 918, 2586, 367, 1.61, 0xf5ab33)
  })
  district((b, f) => {
    village(b, f, map, -1083, 3626, 15, 13, 0.4, 997, hit, 0.65)
    village(b, f, map, -114, 3662, 16, 14, 0.58, 624, hit, 0.62)
    village(b, f, map, 213, 3969, 10, 11, 0.281, 478, hit, 0.6)
    campanile(b, f, -1079, 3574, h(-1079, 3574), 39, hit)
    viaduct(b, f, map, 426, 4169, 128, 85, 10, Math.PI * 0.61, hit, motion, 0)
    balloon(b, -548, 4374, 188, 1.1, 0x2797b2)
  })
  district((b, f) => {
    village(b, f, map, 1427, 4908, 16, 16, -0.71, 708, hit, 0.53)
    village(b, f, map, 709, 5861, 12, 19, -0.38, 369, hit, 0.57)
    campanile(b, f, 673, 5824, h(673, 5824), 48, hit)
    balloon(b, 1100, 4628, 316, 1.24, 0xdc4827)
  })
  district((b, f) => {
    village(b, f, map, 286, 6320, 14, 13, -0.624, 345, hit, 0.57)
    viaduct(b, f, map, 1282, 7577, 453, 73, 11, -0.636, hit, motion, 1)
    village(b, f, map, 1128, 7748, 11, 11, 0.21, 33, hit, 0.41)
  })
  district((b, f) => {
    const spots = [
      [1214, 8687],
      [1002, 9313],
      [764, 9389],
      [-954, 9828],
      [-2265, 9603],
      [65, 10464],
      [-1351, 10840],
    ]
    for (const [index, [x, n]] of spots.entries())
      observatory(b, f, x, n, h(x, n), hit, [0.61, 1, 0.67, 0.91, 0.74, 1, 0.71][index])
    for (const [x, n] of [
      [523, 9084],
      [-2172, 9920],
      [-1344, 11346],
      [-1690, 11181],
    ]) {
      const y = h(x, n)
      b.cylinder(x, n, y - 3, y + 76, 2.41, red, 'mast')
      for (let i = 0; i < 6; i++) b.cylinder(x, n, y + i * 12, y + i * 12 + 6, 2.51 - i * 0.259, white)
      b.part('ball', x, n, y + 76, 1.34, 1.34, 1.34, red)
      hit.cylinder(x, n, y - 4, y + 76, 2.41)
    }
  }, 6800)
  district((b, f) => {
    village(b, f, map, -1779, 12449, 11, 11, 0.49, 989, hit, 0.42)
    village(b, f, map, -1252, 13375, 16, 15, 0.59, 666, hit, 0.66)
    viaduct(b, f, map, -858, 13167, 211, 97, 9, Math.PI * 0.52, hit, motion, 2)
    balloon(b, -1771, 12777, 619, 1.28, 0xee6f22)
    balloon(b, -1483, 13639, 513, 1.21, 0xfab029)
  })
  district((b, f) => {
    village(b, f, map, 82, 13551, 24, 16, 0.22, 405, hit, 0.74)
    village(b, f, map, 1088, 14024, 15, 18, -0.34, 868, hit, 0.66)
    beacon(b, f, 379, 13702, 0.91)
    b.cylinder(379, 13702, -13, 1.8, 18, 0x89796d)
    marina(b, f, map, 251, 13647, 0.946)
  })
  district((b, f) => {
    village(b, f, map, -833, 14824, 22, 18, -0.81, 31, hit, 0.67)
    village(b, f, map, 309, 15103, 18, 17, -0.37, 747, hit, 0.62)
    campanile(b, f, -1021, 14959, h(-1021, 14959), 54, hit)
    beacon(b, f, -1222, 15380, 1.06)
    beacon(b, f, 138, 16940, 1.01)
    balloon(b, -1640, 16316, 181, 1.58, 0xda482b)
  })
  district((b, f) => {
    village(b, f, map, 1701, 17143, 14, 14, 0.647, 635, hit, 0.68)
    village(b, f, map, 811, 17309, 19, 21, 0.117, 307, hit, 0.63)
    beacon(b, f, 910, 17235, 0.84)
    beacon(b, f, 1750, 16765, 1.1)
    balloon(b, 1551, 18317, 214, 1.253, 0x3687ce)
  })
  district((b, f) => {
    village(b, f, map, -1774, 18565, 22, 26, 0.175, 298, hit, 0.76)
    village(b, f, map, -465, 19620, 20, 16, -0.17, 898, hit, 0.68)
    campanile(b, f, -525, 19625, h(-525, 19625), 48, hit)
    marina(b, f, map, -744, 19639, -0.68)
    beacon(b, f, -621, 19622, 1.27)
    beacon(b, f, -2180, 20364, 0.76)
    balloon(b, -1578, 19959, 118, 1.07, 0xff8636)
    balloon(b, -1744, 20176, 245, 1.499, 0xec4343)
    for (const x of [-1206, -1044]) {
      b.cylinder(x, 19940, -1, 7, 14, ink)
      for (let i = 0; i < 8; i++)
        b.cylinder(x, 19940, 7 + 14 * i, 21 + 14 * i, 6.73 - i * 0.37, i % 2 ? white : red)
      b.part('ball', x, 19940, 120, 5, 5, 5, 0xffc632)
      hit.cylinder(x, 19940, 0, 120, 6)
    }
  })
  district((b, f) => airport(b, f, hit))
  // Boats follow shorelines and the final regatta.
  for (const north of [15010, 17100, 19220]) {
    district((b, f) => {
      const rng = random(north)
      for (let i = 0; i < 72; i++) {
        const x = (rng() - 0.5) * 4220,
          n = north + (rng() - 0.5) * 2170
        if (n > field.north - 1120 && x > field.x - 190 && x < field.waterX + 109) continue
        if (map.height(x, -n) < -6)
          boat(b, f, x, n, 0.7 + rng(), rng() * TAU, choose(rng, [white, cream, 0xde5521, 0x19699a]))
      }
    }, 2550)
  }
  function blades(x, n, y, r) {
    const mesh = new T.InstancedMesh(geo.mast, material, 3)
    mesh.position.set(x, y, -n)
    for (let i = 0; i < 3; i++) {
      q.setFromAxisAngle(new T.Vector3(0, 0, 1), (TAU * i) / 3)
      pos.set(0, r / 2, 0).applyQuaternion(q)
      mesh.setMatrixAt(i, matrix.compose(pos, q, scale.set(r * 0.061, r, r * 0.034)))
      mesh.setColorAt(i, tint.setRGB(0.966, 0.957, 0.92))
    }
    mesh.rotation.z = n * 0.193
    hit.rotor(x, n, y, r, mesh)
    scene.add(mesh)
    mesh.layers.enable(2)
    rotors.push(mesh)
  }
  district((b) => {
    for (const [x, n] of [
      [-784, 1042],
      [-863, 1307],
      [-952, 1522],
      [935, 802],
      [1072, 975],
      [1254, 1298],
      [-1134, 2862],
      [-1212, 3064],
      [-1449, 3126],
      [1774, 4456],
      [1901, 4684],
      [-687, 6207],
      [-810, 6511],
      [87, 15683],
      [506, 16993],
      [674, 17033],
      [324, 16906],
      [-1956, 18287],
      [-2176, 18653],
      [-2319, 18934],
    ]) {
      if (h(x, n) > 3) turbine(b, x, n, h(x, n), 89, hit, blades)
    }
  })
  models?.initialize()
  function update(cam, dt, quality = { detail: 1 }, crash = null) {
    motion.update(cam, u.uClock?.value || 0, crash)
    models?.update(cam, quality)
    for (const b of clusters) b.cull(cam.position)
    for (const obj of rotors) {
      obj.rotation.z -= dt * 0.68
      obj.visible = obj.position.distanceTo(cam.position) < 4600
    }
  }
  return { update, collision, models }
}
