export const W = 2049,
  H = 3585,
  CELL = 8,
  WEST = -8192,
  SOUTH = 4096
export function decodeHeight(bytes) {
  const count = W * H
  if (bytes.length !== count * 2) throw Error('Incomplete elevation data')
  const elevation = new Int16Array(count)
  let prev = 0
  for (let i = 0; i < count; i++) {
    if (i % W === 0) prev = 0
    elevation[i] = prev + (bytes[i] | (bytes[i + count] << 8))
    prev = elevation[i]
  }
  function height(x, z) {
    const u = (x - WEST) / CELL,
      v = (SOUTH - z) / CELL
    const a = Math.floor(u),
      b = Math.floor(v)
    if (a < 0 || b < 0 || a >= W - 1 || b >= H - 1) return -97
    const i = a + W * b,
      p = u - a,
      q = v - b
    return (
      ((elevation[i] * (1 - p) + elevation[i + 1] * p) * (1 - q) +
        (elevation[i + W] * (1 - p) + elevation[i + W + 1] * p) * q) *
      0.25
    )
  }
  const ground = (x, z) => Math.max(0, height(x, z))
  return { elevation, height, ground }
}
