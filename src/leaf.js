import * as T from 'three'

// Tileable microstructure for foliage. The red/green channels describe a
// layered broadleaf rosette. Blue/alpha hold narrower, radiating needles.
export function leafSurface() {
  const N = 256
  const data = new Uint8ClampedArray(N * N * 4)
  let key = 660
  const r = () => ((key = (Math.imul(1664525, key) + 1013904223) | 0) >>> 0) / 4294967296
  function leaf(x, y, theta, w, h, k, L, channel) {
    const c = Math.cos(theta),
      s = Math.sin(theta)
    const X = Math.hypot(w * c, h * s) + 1,
      Y = Math.hypot(h * c, w * s) + 1
    for (let i = Math.floor(x - X); i <= x + X; i++) {
      for (let j = Math.floor(y - Y); j <= y + Y; j++) {
        const a = ((i - x) * c + (j - y) * s) / w
        const b = ((j - y) * c - (i - x) * s) / h
        if (Math.abs(a) + b * b > 1) continue
        const offset = (((i & 255) + ((j & 255) << 8)) << 2) + channel
        const q = 1 - b * b
        data[offset] =
          k * (0.76 + q * 0.219 + a * 0.156 + (Math.abs(a) < 0.121 ? 0.198 : 0)) + (r() - 0.5) * 16
        data[offset + 1] = Math.max(data[offset + 1], (L + 0.071 * q) * 255)
      }
    }
  }
  for (const channel of [0, 2]) {
    for (let j = 0; j < 133; j++) {
      const x = r() * N,
        y = r() * N
      const step = channel ? 16 : 9
      const t = r() * 6.28
      const l = r()
      for (let i = 0; i < step; i++) {
        const a = t + (6.283 * i) / step + r() * 0.464
        const len = (channel ? 11 : 8) * (0.74 + 0.537 * r())
        const radius = len * (0.614 + r() * 0.785)
        const k = (0.22 + 0.51 * r() + 0.231 * l) * 255
        leaf(
          x - Math.sin(a) * radius,
          y + Math.cos(a) * radius,
          a,
          channel ? 1.77 : 3.88,
          len,
          k,
          0.43 + 0.39 * l + r() * 0.154,
          channel,
        )
      }
    }
  }
  const tex = new T.DataTexture(new Uint8Array(data.buffer), N, N)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipMapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
