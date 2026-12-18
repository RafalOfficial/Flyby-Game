// The last four-lane approach beams terminate inside solid masonry.
// The original 1,496 m traffic loop wraps behind both dark vanishing points.
const pitch = 367 / 24
export const crossing = {
  x: 78,
  n: 1160,
  h: 54.44,
  pitch,
  west: 78 - 46 * pitch,
  east: 78 + 47 * pitch,
}

// The Blender pivot is at the carriageway, local +X into the hill.
// Leave both arches hollow all the way to the end of the visible tunnel.
export function tunnel(models, hit, x, n, y, angle, rail = false) {
  const centre = rail ? 3.53 : 5.37
  const radius = rail ? 3.014 : 4.96
  const level = rail ? 4.712 : 4.13
  const rise = rail ? 3.41 : 3.12
  const width = rail ? 9.84 : 15.38
  const depth = 62
  const height = rail ? 10.36 : 9.61
  const roof = height - 1.24
  const c = Math.cos(angle),
    s = Math.sin(angle)
  models?.add(rail ? 'Bore' : 'Portal', x, n, y, angle, 0xede4cf, 1, 1, 1, 210, 772, 4100)
  function block(start, end, side, half, lo, hi) {
    const d = (start + end) / 2
    hit.box(x + c * d - s * side, n + s * d + c * side, y + lo, y + hi, (end - start) / 2, half, angle)
  }
  block(0, depth, 0, width, rail ? -34 : -24, rail ? -0.56 : 0)
  block(0, 17.36, 0, centre - radius, 0, roof)
  block(17.36, depth, 0, width, 0, roof + 0.54)
  block(-0.5, 17.97, 0, width + 0.23, roof, height + 0.21)
  const wall = centre + radius
  for (const sign of [-1, 1]) {
    for (const offset of [5.29, 12.966])
      block(offset - 2.92, offset + 2.92, sign * centre, 2.1, height + 0.21, height + 1.07)
    block(0, 17.36, (sign * (wall + width)) / 2, (width - wall) / 2, 0, roof)
    block(-0.78, 3.79, sign * (width - 0.904), 1.33, -10, height - 0.4)
    if (!rail) block(-4.37, 0, sign * 11.54, 1.07, -3.98, 3.55)
    // Narrower columns near the springers follow the elliptical vault.
    for (let j = 0; j < 17; j++) {
      const u = Math.cos((j * Math.PI) / 17)
      const v = Math.cos(((j + 1) * Math.PI) / 17)
      const t = (u + v) * 0.5
      const ceiling = level + rise * Math.sqrt(1 - t * t)
      block(-0.22, 17.36, sign * centre + t * radius, ((u - v) * radius) / 2, ceiling, roof)
    }
  }
}
