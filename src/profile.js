import { aircraft, total, clamp } from './flight.js'

export const defaults = {
  plane: 'kestrel',
  colors: {},
  camera: 'chase',
  quality: 'auto',
  cap: 60,
  adaptive: true,
  showFPS: false,
  weather: 'clear',
  input: 'keyboard',
  invert: false,
  sensitivity: 1,
  levelCamera: false,
  imperial: false,
  hints: true,
  volume: 0.46,
  muted: false,
  touch: 'auto',
  showMap: true,
  director: true,
  trim: false,
  scenic: false,
  haptics: true,
}
const keys = {
  camera: ['chase', 'wide', 'cockpit'],
  weather: ['clear', 'gold', 'dusk', 'haze'],
  input: ['keyboard', 'mouse'],
  quality: ['auto', 'low', 'medium', 'high', 'ultra'],
  cap: [0, 30, 45, 60, 90, 120, 144],
  plane: aircraft.map((a) => a.id),
  touch: ['auto', 'on', 'off'],
}

export function read(key) {
  try {
    return JSON.parse(localStorage.getItem('flyby.v1.' + key))
  } catch {
    return null
  }
}
export function save(key, data) {
  try {
    localStorage.setItem('flyby.v1.' + key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}
export function loadSettings() {
  const raw = read('options') || {}
  const opts = { ...defaults, colors: {} }
  for (const key of Object.keys(defaults)) {
    if (typeof defaults[key] === 'boolean' && typeof raw[key] === 'boolean') opts[key] = raw[key]
    if (keys[key]?.includes(raw[key])) opts[key] = raw[key]
  }
  for (const id of keys.plane) {
    const color = raw.colors?.[id]
    if (/^#[a-f0-9]{6}$/i.test(color)) opts.colors[id] = color
  }
  if (Number.isFinite(raw.sensitivity)) opts.sensitivity = clamp(raw.sensitivity, 0.35, 1.8)
  if (Number.isFinite(raw.volume)) opts.volume = clamp(raw.volume, 0, 1)
  return opts
}

export function checkpoint(sim) {
  if (sim.free) return
  if (sim.finished) save('checkpoint', null)
  else if (sim.index > 0)
    save('checkpoint', {
      index: sim.index,
      startIndex: sim.startIndex,
      elapsed: sim.elapsed,
      centres: sim.centres,
      travel: sim.travel,
      retries: sim.retries,
      assisted: sim.assisted,
      plane: sim.plane.id,
    })
}
export function savedFlight() {
  const b = read('checkpoint')
  return b &&
    Number.isInteger(b.index) &&
    b.index > 0 &&
    b.index < total &&
    keys.plane.includes(b.plane) &&
    ['elapsed', 'centres', 'travel', 'retries'].every((k) => Number.isFinite(b[k]) && b[k] >= 0)
    ? b
    : null
}
export function best(sim) {
  const id = 'best.' + sim.plane.id
  let record = read(id)
  if (!Number.isFinite(record) || record <= 0) record = null
  if (sim.finished && sim.bestEligible && (!record || sim.elapsed < record)) {
    save(id, sim.elapsed)
    return { time: sim.elapsed, newBest: true }
  }
  return { time: record, newBest: false }
}
