import { clamp } from './math.js'

// Scenery uses east / north. The grid and all probes use world X / Y / Z.
// A 12 m halo covers the longest aircraft, including its swept substep.
const cell = 96,
  halo = 12
const key = (x, z) => Math.floor(x / cell) * 2048 + Math.floor(z / cell)

function normal(dx, dy, dz, depth, kind) {
  const scale = 1 / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1)
  return { nx: dx * scale, ny: dy * scale, nz: dz * scale, depth, kind }
}
export function solids() {
  const cells = new Map()
  function place(x, n, lo, hi, w, d, check) {
    const shape = { x, z: -n, lo, hi, w, d, check }
    for (let i = Math.floor((x - w - halo) / cell); i <= Math.floor((x + w + halo) / cell); i++)
      for (let j = Math.floor((-n - d - halo) / cell); j <= Math.floor((-n + d + halo) / cell); j++) {
        const k = i * 2048 + j
        if (!cells.has(k)) cells.set(k, [])
        cells.get(k).push(shape)
      }
  }
  function box(x, n, lo, hi, w, d, angle = 0, kind = 'structure') {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    place(
      x,
      n,
      lo,
      hi,
      Math.abs(w * c) + Math.abs(d * s),
      Math.abs(w * s) + Math.abs(d * c),
      (X, Y, Z, r) => {
        const u = c * (X - x) - s * (Z + n),
          v = s * (X - x) + c * (Z + n)
        const dx = w + r - Math.abs(u),
          dz = d + r - Math.abs(v)
        if (dx <= 0 || dz <= 0) return null
        const dy = Math.min(Y - lo, hi - Y) + r
        if (dy < Math.min(dx, dz)) return normal(0, Y - lo > hi - Y ? 1 : -1, 0, dy, kind)
        return dx < dz
          ? normal(c * Math.sign(u), 0, -s * Math.sign(u), dx, kind)
          : normal(s * Math.sign(v), 0, c * Math.sign(v), dz, kind)
      },
    )
  }
  function cylinder(x, n, lo, hi, width, kind = 'structure') {
    place(x, n, lo, hi, width, width, (X, Y, Z, r) => {
      const dx = X - x,
        dz = Z + n,
        d = dx * dx + dz * dz
      if (d > (r + width) ** 2) return null
      const side = r + width - Math.sqrt(d)
      const cap = Math.min(Y - lo, hi - Y) + r
      return cap < side ? normal(0, Y - lo > hi - Y ? 1 : -1, 0, cap, kind) : normal(dx, 0, dz, side, kind)
    })
  }
  function cable(x, n, y, X, N, Y, width, kind = 'cable') {
    const a = X - x,
      b = Y - y,
      c = n - N,
      l = a * a + b * b + c * c
    place(
      (x + X) / 2,
      (n + N) / 2,
      Math.min(y, Y) - width,
      Math.max(y, Y) + width,
      Math.abs(a) / 2 + width,
      Math.abs(c) / 2 + width,
      (px, py, pz, r) => {
        const t = clamp(((px - x) * a + (py - y) * b + (pz + n) * c) / l, 0, 1)
        const dx = px - x - a * t,
          dy = py - y - b * t,
          dz = pz + n - c * t
        const d = dx * dx + dy * dy + dz * dz
        return d < (r + width) ** 2 ? normal(dx, dy, dz, width + r - Math.sqrt(d), kind) : null
      },
    )
  }
  function rotor(x, n, y, span, node) {
    place(x, n, y - span, y + span, span, span * 0.04, (X, Y, Z, r) => {
      const dx = X - x,
        dy = Y - y
      if (dx * dx + dy * dy > (span + r) ** 2) return null
      for (let i = 0; i < 3; i++) {
        const a = node.rotation.z + (i * Math.PI * 2) / 3,
          c = Math.cos(a),
          s = Math.sin(a)
        const t = clamp(dy * c - dx * s, 0, span)
        const ex = dx + t * s,
          ey = dy - t * c,
          ez = Z + n
        const d = ex * ex + ey * ey + ez * ez,
          rad = r + span * 0.046
        if (d < rad * rad) return normal(ex, ey, ez, rad - Math.sqrt(d), 'rotor')
      }
      return null
    })
  }
  function train(x, n, y, length, angle, lane, speed) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const route = { t: 0 }
    const end = length * 0.5 + 72
    const w = Math.abs(c) * end + 6,
      d = Math.abs(s) * end + 6
    place(x, n, y, y + 4.627, w, d, (X, Y, Z, r) => {
      const u = c * (X - x) - s * (Z + n) - route.t
      const v = -s * (X - x) - c * (Z + n) - lane
      const dx = 70.841 + r - Math.abs(u),
        dz = 1.971 + r - Math.abs(v)
      const h = 4.414 - Math.max(0, Math.abs(u) - 64.517) * 0.392
      const dy = Math.min(Y - y, y + h - Y) + r
      if (Math.min(dx, dz, dy) <= 0) return null
      const hit =
        dy < Math.min(dx, dz)
          ? normal(0, 1, 0, dy, 'train')
          : dx < dz
            ? normal(c * Math.sign(u), 0, -s * Math.sign(u), dx, 'train')
            : normal(-s * Math.sign(v), 0, -c * Math.sign(v), dz, 'train')
      hit.vx = c * speed
      hit.vz = -s * speed
      return hit
    })
    return route
  }
  function traffic(x, n, y, length) {
    const width = 10,
      west = x - length * 0.5
    const slots = Array.from({ length: Math.ceil(length / width) + 2 }, () => [])
    const bin = (pos) => 1 + Math.floor((pos - west) / width)
    place(x, n, y, y + 2.55, length * 0.5 + 3, 9, (X, Y, Z, r) => {
      const start = Math.max(0, bin(X - r - 2.61)),
        end = Math.min(slots.length - 1, bin(X + r + 2.61))
      for (let i = start; i <= end; i++) {
        for (const car of slots[i]) {
          const dx = car.half + r - Math.abs(X - car.x),
            dz = 1 + r - Math.abs(Z - car.z)
          const dy = Math.min(Y - y, y + car.height - Y) + r
          if (Math.min(dx, dz, dy) <= 0) continue
          const hit =
            dy < Math.min(dx, dz)
              ? normal(0, 1, 0, dy, 'vehicle')
              : dx < dz
                ? normal(Math.sign(X - car.x), 0, 0, dx, 'vehicle')
                : normal(0, 0, Math.sign(Z - car.z), dz, 'vehicle')
          hit.vx = car.speed
          hit.carId = car.id
          hit.carX = car.x
          hit.carZ = car.z
          return hit
        }
      }
      return null
    })
    return {
      clear() {
        for (const a of slots) a.length = 0
      },
      add(car) {
        slots[bin(car.x)]?.push(car)
      },
    }
  }
  function probe(x, y, z, r, coarse = false) {
    const bucket = cells.get(key(x, z))
    if (!bucket) return null
    for (let i = 0; i < bucket.length; i++) {
      const s = bucket[i]
      if (y < s.lo - r || y > s.hi + r || Math.abs(x - s.x) > s.w + r || Math.abs(z - s.z) > s.d + r) continue
      if (coarse) return true
      const h = s.check(x, y, z, r)
      if (h) return h
    }
    return null
  }
  const collision = (x, y, z, r = 1.42) => !!probe(x, y, z, r)
  // Query load-bearing surfaces independently from vehicles, rigging and
  // obstacles on top of them. A plane may still pass below a deck.
  collision.support = (x, y, z, reach) => {
    const bucket = cells.get(key(x, z))
    let best = -Infinity
    if (!bucket) return best
    for (let i = 0; i < bucket.length; i++) {
      const shape = bucket[i]
      if (
        shape.hi > y + 0.79 ||
        shape.hi < y - reach ||
        shape.hi <= best ||
        Math.abs(x - shape.x) > shape.w ||
        Math.abs(z - shape.z) > shape.d
      )
        continue
      const h = shape.check(x, shape.hi, z, 0.009)
      if (h && h.ny > 0.927 && ['structure', 'boat'].includes(h.kind)) best = shape.hi
    }
    return best
  }
  collision.near = (x, y, z) => !!probe(x, y, z, halo, true)
  collision.probe = probe
  return { hit: { box, cylinder, cable, rotor, traffic, train }, collision }
}
