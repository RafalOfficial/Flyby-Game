export const DEG = Math.PI / 180
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const mix = (a, b, f) => a + (b - a) * f
export const damp = (a, b, hz, dt) => mix(a, b, 1 - Math.exp(-hz * dt))
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
