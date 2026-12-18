export const $ = (selector) => document.querySelector(selector)
export const by = (id) => document.getElementById(id)
export function show(element, value) {
  if (element.hasAttribute('hidden') === !!value) element.toggleAttribute('hidden', !value)
}
export function write(element, value) {
  if (element.textContent !== String(value)) element.textContent = value
}
export const pad = (n) => String(n).padStart(2, '0')
export const clock = (t) =>
  pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t) % 60) + '.' + Math.floor((t % 1) * 10)
export const speed = (v, imperial) => Math.round(v * (imperial ? 2.23694 : 3.6))
export const altitude = (v, imperial) => Math.round(v * (imperial ? 3.28084 : 1))
export function lengthText(m, imperial) {
  if (imperial) return m > 528 ? (m / 1609.344).toFixed(1) + ' mi' : Math.round(m * 3.28084) + ' ft'
  return m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m'
}

const icons = {
  flag: 'M5 21V4m0 1c5-5 9 4 15 0v10c-6 4-10-5-15 0',
  gear: 'M9.8 2h4.4l.6 2.45 2.09 1.16 2.42-.67 2.18 3.78-1.82 1.84v2.88l1.82 1.84-2.18 3.78-2.42-.67-2.09 1.16L14.2 22H9.8l-.6-2.45-2.09-1.16-2.42.67-2.18-3.78 1.82-1.84v-2.88L2.51 8.72l2.18-3.78 2.42.67L9.2 4.45ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  pause: 'M7 5h2v14H7zM15 5h2v14h-2z',
  camera:
    'M3.5 7h3L9 4h6l2.5 3h3A1.5 1.5 0 0 1 22 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18.5v-10A1.5 1.5 0 0 1 3.5 7ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  sound: 'M3 9h4l5-4v14l-5-4H3zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9.2 9.2 0 0 1 0 13',
  mute: 'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  shrink: 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  close: 'M6 6l12 12M6 18 18 6',
  speed: 'M3.66 18a10 10 0 1 1 16.68 0M12 14l5-6M12 13a1 1 0 1 0 .01 0M4 13h1m14 0h1M7 8l.5.5M12 6v1',
  altitude: 'M2 19 10.5 4l4.8 8L18 8l5 11H2Zm5-9 2 2 2-2 2 2 1.4-1M15 12l2 3',
  aircraft:
    'M10.8 3.5Q12 .5 13.2 3.5l.73 5.4 8.07 5v2l-8.28-2.2-.47 5.22 2.54 1.95v1.53L12 21.3l-3.79 1.1v-1.53l2.54-1.95-.47-5.22L2 15.9v-2l8.07-5Z',
  play: 'M6 4.8c0-1 .9-1.54 1.8-1.03L20 11c.8.48.8 1.52 0 2L7.8 20.23c-.9.51-1.8-.03-1.8-1.03Z',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  direction: 'M12 2 22 22 12 17 2 22Z',
  check: 'M4 12l5 5L20 6',
  reset: 'M4 10a8.6 8.6 0 1 1 1.5 8M4 4v6h6',
  turnL: 'M4 5v6h6M4 11c2-7 15-6 15 4v4',
  turnR: 'M20 5v6h-6m6 0C18 4 5 5 5 15v4',
  orbit: 'M2 12c0-7 20-7 20 0s-19 7-20 .3M12 4v16M5 10l-3 3-2-3',
  star: 'm12 2 2.9 6.4 7.1.8-5.2 4.9 1.4 7-6.2-3.5-6.2 3.5 1.4-7L2 9.2l7.1-.8Z',
  route: 'M4 18h12a4 4 0 1 0 0-8H8a3 3 0 0 1 0-6h10M5 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 2l3 2-3 2',
  pin: 'M19.6 10c0 5-7.6 12-7.6 12s-7.6-7-7.6-12a7.6 7.6 0 1 1 15.2 0ZM15 10a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  autopilot: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v3m0 14v3M2 12h3m14 0h3m-7-3-2.1 3.9L9 15l2.1-3.9Z',
  time: 'M20.5 13a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0M12 8v5l3 2M9 2h6',
  keyboard:
    'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8',
  screen: 'M4 4h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M8 21h8m-4-3v3',
  photo: 'M3 3h18v18H3zM3 17l5-5 4 4 3-3 6 6M16 8a1 1 0 1 0-2 0 1 1 0 1 0 2 0',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
}
export function icon(name) {
  const filled = ['play', 'pause', 'aircraft', 'direction', 'star'].includes(name)
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${filled ? 1.24 : 1.9}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`
}
export function setupIcons() {
  document.querySelectorAll('[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)))
}
export function actionIcon(button, name, label) {
  const b = $(button)
  b.innerHTML = icon(name)
  b.title = label
  b.setAttribute('aria-label', label.split(' (')[0])
}

// Plan views keep the aircraft identifiable at very small menu sizes.
const profiles = {
  kestrel: 'M0 5 1.5 7 11 7 11 8 3 8 4 14 29 18 31 21 30 25 4 25 1.8 43 10 46 11 49 1.7 49 0 52Z',
  vector:
    'M0 1 1.8 7 3.6 16 6.1 18 8.4 17 10.1 19 10.8 22 23 34 24 31 25 33 25 40 22.8 39 9.6 40 15 46 15 51 7 49 6 50 1.5 50 0 47Z',
  finch:
    'M0 9 2 10 10 10 10 11 2.4 11 3 14 29 17Q33 20 29 26L6 27 1 24 1 28 8 46 9 48 1 49 0 52 0 44 6 45 0 32Z',
  moth: 'M0 4 2 6 10 6 10 7 2 7 4 13 25 15 28 17 29 22 26 23 5 21 3 23 20 24 25 26 24 28 3 27 2 41 9 44 10 48 2 49 0 52Z',
  marlin:
    'M0 5Q3 6 3.4 15L6 15 6 10 3 10 3 9 8 9 9 8 10 9 14 9 14 10 10 10 11 15 28 17 32 19 32 24 29 26 11 26 9 30 8 26 3 26 1.5 40 10 43 10 46 2 46 0 49Z',
}
export function silhouette(id) {
  return `<svg aria-hidden="true" class="silhouette" viewBox="-34 0 68 54" fill="currentColor"><path d="${profiles[id]}"/><path transform="scale(-1 1)" d="${profiles[id]}"/></svg>`
}
