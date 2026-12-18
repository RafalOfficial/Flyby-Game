import { DEG, clamp, total } from './flight.js'
import { speed, altitude, pad } from './ui.js'

const tau = Math.PI * 2
const white = '#e5edf1'
const mint = '#9ff8d8'
const amber = '#fbc055'
function gradient(ctx, y0, y1, ...steps) {
  const g = ctx.createLinearGradient(0, y0, 0, y1)
  steps.forEach((v, i) => g.addColorStop(i / (steps.length - 1), v))
  return g
}
function line(ctx, x, y, X, Y, color, w = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = w
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(X, Y)
  ctx.stroke()
}
function rect(ctx, x, y, w, h, fill, r = 0, stroke = '', lw = 1) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.lineWidth = lw
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}
function dot(ctx, x, y, r, fill, stroke = '', width = 1) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke()
  }
}
function text(ctx, value, x, y, px, color = white, weight = 600) {
  ctx.font = `${weight} ${px}px Inter,Arial,sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(value, x, y)
}
function screw(ctx, x, y) {
  dot(ctx, x, y, 4.2, '#0e1114', '#788189', 0.79)
  dot(ctx, x - 0.4, y - 0.4, 3.1, '#717a7c')
  line(ctx, x - 2.6, y - 1.6, x + 2.6, y + 1.6, '#202128', 1.31)
}
function glass(ctx, r) {
  ctx.beginPath()
  ctx.arc(0, 0, r, Math.PI * 1.03, Math.PI * 1.84)
  ctx.quadraticCurveTo(-r * 0.36, -r * 0.51, -r, -r * 0.063)
  ctx.fillStyle = 'rgba(204,230,252,.073)'
  ctx.fill()
}
function gauge(ctx, x, y, r, config, staticPass) {
  const { value, max, title, unit, ticks, color = amber } = config
  const start = -2.035,
    sweep = 4.07
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r / 80, r / 80)
  if (staticPass) {
    rect(ctx, -80, -80, 160, 160, gradient(ctx, -80, 80, '#3b434a', '#0d0f11'), 19, '#030507', 1.4)
    for (const s of [-1, 1]) for (const t of [-1, 1]) screw(ctx, s * 69, t * 69)
    dot(ctx, 0, 0, 78, '#080a0b', '#5b6871', 2)
    dot(ctx, 0, 0, 71, gradient(ctx, -60, 73, '#161c20', '#232c32'), '#465158', 2)

    if (!config.attitude) {
      for (let i = 0; i <= ticks * 5; i++) {
        const angle = start + (sweep * i) / (ticks * 5)
        const dx = Math.sin(angle),
          dy = -Math.cos(angle)
        const rad = i % 5 ? 60 : 54
        line(
          ctx,
          dx * rad,
          dy * rad,
          dx * 66,
          dy * 66,
          i > ticks * 4.4 ? '#fc774e' : white,
          i % 5 ? 1.17 : 2.15,
        )
        if (i % 5 === 0)
          text(ctx, Math.round(((i / 5) * max) / ticks), dx * 46.5, dy * 46.5, max >= 1000 ? 8.8 : 9.6)
      }
      text(ctx, title, 0, -23, 8, white)
      rect(ctx, -29, 21, 58, 21, '#060b0f', 3, '#596068')
      text(ctx, unit, 0, 54, 9, '#a6b0bd')
    }
    ctx.restore()
    return
  }
  if (config.attitude) {
    const { pitch, bank } = config.attitude
    ctx.save()
    ctx.beginPath()
    ctx.arc(0, 0, 65, 0, tau)
    ctx.clip()
    ctx.rotate(-bank)
    const v = pitch * 105
    rect(ctx, -128, v - 210, 256, 210, gradient(ctx, v - 80, v, '#1265a0', '#67b5e3'))
    rect(ctx, -128, v, 256, 210, gradient(ctx, v, v + 87, '#ab6544', '#573d2c'))
    line(ctx, -100, v, 100, v, white, 2.1)
    for (let i = -6; i <= 6; i++) {
      if (!i) continue
      const length = i % 2 ? 11 : 21
      line(ctx, -length, v + i * 11, length, v + i * 11, white, 1.19)
      if (i % 2 === 0) text(ctx, Math.abs(i * 5), -31, v + i * 11, 8)
    }
    ctx.restore()
    for (const sign of [-1, 1]) {
      line(ctx, sign * 10, 1, sign * 44, 1, '#14171a', 6)
      line(ctx, sign * 10, 1, sign * 44, 1, amber, 3)
      line(ctx, sign * 10, 0, sign * 10, 9, amber, 3)
    }
    dot(ctx, 0, 0, 3, amber)
    ctx.save()
    for (let i = -6; i <= 6; i++) {
      ctx.rotate(i * 10 * DEG)
      line(ctx, 0, -64, 0, i % 3 ? -58 : -54, white, i % 3 ? 1.3 : 2.1)
      ctx.rotate(-i * 10 * DEG)
    }
    ctx.restore()
  } else {
    text(ctx, Math.round(value), 0, 32, 15, mint, 700)
    ctx.save()
    ctx.rotate(start + sweep * clamp(value / max, 0, 1))
    line(ctx, 0, 13, 0, -61, '#0008', 5)
    line(ctx, 0, 13, 0, -61, color, 2.82)
    ctx.restore()
    dot(ctx, 0, 0, 7, '#41474c', '#92999d')
    dot(ctx, 0, 0, 4, '#141618')
  }
  glass(ctx, 70)
  ctx.restore()
}

function instruments(ctx, plane, imp, sim, v, alt) {
  const staticPass = !sim
  gauge(ctx, 0, -97, 86, { attitude: sim || true }, staticPass)
  gauge(
    ctx,
    -178,
    -89,
    78,
    {
      title: 'AIRSPEED',
      value: v,
      max:
        plane === 'vector'
          ? imp
            ? 480
            : 800
          : plane === 'finch'
            ? imp
              ? 200
              : 320
            : plane === 'marlin'
              ? imp
                ? 280
                : 480
              : imp
                ? 256
                : 400,
      ticks: 8,
      unit: imp ? 'MPH' : 'KM/H',
    },
    staticPass,
  )
  gauge(
    ctx,
    178,
    -89,
    78,
    {
      title: 'ALTITUDE',
      value: alt,
      max: imp ? 12500 : 4000,
      ticks: 5,
      unit: imp ? 'FEET' : 'METRES',
    },
    staticPass,
  )
}

function plate(width, height, plane, paint, imp) {
  const layer = document.createElement('canvas')
  layer.width = width
  layer.height = height
  const ctx = layer.getContext('2d')
  const bronze = plane === 'moth' || plane === 'finch'
  const jet = plane === 'vector'
  const top = bronze ? '#704731' : '#3c454b'
  const scale = Math.min(width / 1140, height / 730)
  ctx.translate(width / 2, height)
  ctx.scale(scale, scale)
  const w = width / (2 * scale),
    h = height / scale
  function arch(sign) {
    ctx.save()
    ctx.scale(sign, 1)
    const rib = new Path2D()
    rib.moveTo(w + 16, -22)
    rib.bezierCurveTo(w * 0.68, -h * 0.35, w * 0.79, -h * 0.965, w * 0.51, -h * 1.15)
    for (const [color, lw] of [
      ['#061018', 40],
      [top, 33],
      ['#151a1e', 22],
      ['#46535a', 4],
    ]) {
      ctx.strokeStyle = color
      ctx.lineWidth = lw
      ctx.stroke(rib)
    }
    const haze = ctx.createLinearGradient(w * 0.62, 0, w, 0)
    haze.addColorStop(0, '#e1f4ff00')
    haze.addColorStop(1, '#bcd9ee33')
    ctx.fillStyle = haze
    ctx.fillRect(w * 0.62, -h, w * 0.42, h)
    ctx.restore()
  }
  if (!bronze) {
    arch(-1)
    arch(1)
  }
  const cover = new Path2D()
  cover.moveTo(-w - 12, 32)
  cover.lineTo(-w - 12, -48)
  cover.lineTo(-514, -94)
  cover.quadraticCurveTo(-426, -106, -394, -142)
  cover.quadraticCurveTo(-366, -189, -305, -194)
  cover.quadraticCurveTo(0, -222, 305, -194)
  cover.quadraticCurveTo(366, -189, 394, -142)
  cover.quadraticCurveTo(426, -106, 514, -94)
  cover.lineTo(w + 12, -48)
  cover.lineTo(w + 12, 32)
  cover.closePath()
  ctx.strokeStyle = '#05090d'
  ctx.lineWidth = 16
  ctx.stroke(cover)
  ctx.strokeStyle = jet ? '#495a63' : paint
  ctx.lineWidth = 7
  ctx.stroke(cover)
  ctx.fillStyle = gradient(ctx, -218, 0, top, '#0a0c10', top, bronze ? '#41291c' : '#14191c')
  ctx.fill(cover)
  for (let i = 0; i < 2; i++) {
    ctx.translate(0, 7)
    ctx.strokeStyle = i ? '#0c1012' : '#acbabd5c'
    ctx.lineWidth = i ? 8 : 1
    ctx.stroke(cover)
  }
  ctx.translate(0, -14)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) screw(ctx, (266 + i * 29) * s, -159 + i * 12)
    rect(ctx, s * 433 - 41, -82, 82, 89, '#13181c', 8, '#525e63', 1.41)
    for (let i = -1; i <= 1; i++) {
      const x = s * 433 + i * 23
      dot(ctx, x, -53, 7, '#3a3b3e', '#879097')
      rect(ctx, x - 3, -61 - i * 5, 6, 16, '#a4a8aa', 3)
      dot(ctx, x, -28, 3.1, i === 1 ? '#e98e37' : '#4aa788')
    }
    text(ctx, s === 1 ? 'NAV    STB    PIT' : 'ALT    AVN    MAG', s * 433, -71, 7, '#c7cdd2')
  }
  instruments(ctx, plane, imp)
  return layer
}

export class Cockpit {
  constructor(canvas) {
    this.canvas = canvas
    this.last = -99
  }
  draw(sim, settings, now, rig) {
    const c = this.canvas
    const ratio = Math.min(1.45, devicePixelRatio)
    const w = Math.round(innerWidth * ratio),
      h = Math.round(innerHeight * ratio)
    const f = sim.plane
    const viewShift = clamp(rig.lookX, -1.7, 1.7) * -71
    c.style.transform =
      'translate(' +
      viewShift +
      '%, ' +
      rig.lookY * 68 +
      '%) rotate(' +
      (settings.levelCamera ? sim.bank : 0) +
      'rad)'
    const paint = settings.colors[f.id] || f.color
    const imp = settings.imperial
    const id = f.id + paint + imp
    const fresh = !this.frame || this.id !== id || c.width !== w || c.height !== h
    if (fresh) {
      this.id = id
      c.width = w
      c.height = h
      this.frame = plate(w, h, f.id, paint, imp)
    } else if (now - this.last < 33) return
    this.last = now
    const v = speed(sim.speed, imp),
      alt = altitude(sim.y, imp)
    const key = [
      v,
      alt,
      Math.round(sim.yaw / DEG),
      Math.round(sim.bank * 400),
      Math.round(sim.pitch * 400),
      Math.round(sim.throttle * 100),
      sim.auto,
      sim.landing,
      sim.free,
      sim.index,
      sim.danger,
      sim.stall > 0.24,
      sim.damage.worst,
    ].join('|')
    if (!fresh && this.readout === key) return
    this.readout = key
    const ctx = c.getContext('2d')
    const unit = Math.min(w / 1140, h / 730)
    if (fresh) ctx.drawImage(this.frame, 0, 0)
    else {
      // Only clear and composite the region with needles, screens and a moving horizon.
      const left = Math.floor(w * 0.5 - 380 * unit)
      const top = Math.floor(h - 192 * unit)
      ctx.clearRect(left, top, w - 2 * left, h - top)
      ctx.drawImage(this.frame, left, top, w - 2 * left, h - top, left, top, w - 2 * left, h - top)
      if (f.id === 'vector') {
        const x = Math.floor(w * 0.5 - 87 * unit),
          y = Math.floor(h * 0.54 - 25 * unit)
        const a = Math.ceil(174 * unit + 2),
          b = Math.ceil(82 * unit + 2)
        ctx.clearRect(x, y, a, b)
        ctx.drawImage(this.frame, x, y, a, b, x, y, a, b)
      }
    }
    ctx.save()
    ctx.translate(w / 2, h)
    ctx.scale(unit, unit)
    instruments(ctx, f.id, imp, sim, v, alt)
    rect(ctx, 272, -111, 101, 92, '#0c0f13', 8, '#50595d')
    text(ctx, 'HEADING', 322, -96, 10, '#b9c9d2')
    text(
      ctx,
      String(Math.round((sim.yaw / DEG + 360) % 360) % 360).padStart(3, '0') + '°',
      322,
      -74,
      24,
      mint,
    )
    const caution = sim.danger
      ? 'PULL UP'
      : sim.stall > 0.24
        ? 'STALL'
        : sim.damage.left.lost
          ? 'L WING'
          : sim.damage.right.lost
            ? 'R WING'
            : sim.damage.worst
              ? 'CAUTION'
              : ''
    if (caution) rect(ctx, 279, -55, 87, 25, '#9b2518', 3)
    text(
      ctx,
      caution || (sim.auto ? 'AUTO' : 'MANUAL'),
      322,
      -42,
      13,
      caution ? '#fff' : sim.auto ? mint : amber,
    )
    rect(ctx, -373, -111, 101, 92, '#0c0f13', 8, '#50595d')
    text(ctx, 'THROTTLE', -323, -96, 10, '#b9c9d2')
    text(ctx, Math.round(sim.throttle * 100) + '%', -323, -74, 21, mint)
    for (let i = 0; i < 14; i++)
      rect(ctx, -362 + i * 5.7, -51, 4, 13, i / 14 < sim.throttle ? amber : '#424449')
    if (f.id === 'vector') {
      ctx.globalAlpha = 0.78
      const y = (-h / unit) * 0.46
      line(ctx, -72, y, -19, y, mint, 2)
      line(ctx, 19, y, 72, y, mint, 2)
      dot(ctx, 0, y, 10, 'transparent', mint, 2)
      line(ctx, 0, y - 18, 0, y - 10, mint, 2)
      const navigation = sim.landing ? 'RWY 36' : sim.free ? '' : `G ${pad(Math.min(sim.index + 1, total))}`
      text(ctx, navigation, 0, y + 39, 13, mint)
    }
    ctx.restore()
  }
}
