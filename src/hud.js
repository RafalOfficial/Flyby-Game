import * as T from 'three'
import { by, show, write, speed, altitude, pad, clock, lengthText, icon } from './ui.js'
import { gates, regionAt, total, clamp, distance, DEG, wrap } from './flight.js'
import { CELL, W, H, WEST, SOUTH } from './elevation.js'
import { field, isFloat, gearHeight, axis, surface } from './airfield.js'

const tau = Math.PI * 2
const gold = '#ffce39'
const trackColor = '#ffda48'
const gatePoint = new T.Vector3(),
  eyePoint = new T.Vector3()
const vectorPoint = new T.Vector3()
const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
const heading = (h) => String(Math.round((h / DEG + 360) % 360) % 360).padStart(3, '0') + '°'
function mapTexture(map) {
  const scale = 2
  const w = (W - 1) / scale,
    h = (H - 1) / scale
  const atlas = document.createElement('canvas')
  atlas.width = w
  atlas.height = h
  const ctx = atlas.getContext('2d')
  const im = ctx.createImageData(w, h)
  const data = map.elevation
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const j = (H - 1 - y * scale) * W + x * scale
      const a = data[j] * 0.25
      const i = (x + y * w) * 4
      if (a < 0) {
        const t = 7 * clamp(1 + a / 24, 0, 1)
        im.data[i] = 17 + t
        im.data[i + 1] = 48 + t * 2
        im.data[i + 2] = 69 + t * 2
      } else {
        const shade = clamp(0.24 * (data[j + 2] - data[j] - data[j - W] + data[j]), -34, 30)
        const contour = a < 4 ? 47 : a % 92 < 7 ? 10 : 0
        const t = Math.sqrt(a / 1900)
        im.data[i] = 71 + 108 * t + shade + contour
        im.data[i + 1] = 120 + 59 * t + shade + contour
        im.data[i + 2] = 110 + 76 * t + shade + contour
      }
      im.data[i + 3] = 255
    }
  ctx.putImageData(im, 0, 0)
  return atlas
}
function circle(ctx, x, y, r, fill, stroke, w = 1) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.lineWidth = w
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}
function planeIcon(ctx, x, y, s, angle = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(s, s)
  const glyph = new Path2D(
    'M0 -15 Q2.5 -15 2.7 -5 L13 1.4 V5 L2.1 2.6 L1.7 9 L5 11.6 L5 14 L0 12.5 L-5 14 V11.6 L-1.7 9 L-2.1 2.6 L-13 5 V1.4 L-2.7 -5 Q-2.5 -15 0 -15',
  )
  ctx.strokeStyle = '#10242a'
  ctx.lineWidth = 2.3
  ctx.lineJoin = 'round'
  ctx.stroke(glyph)
  ctx.fillStyle = '#fff'
  ctx.fill(glyph)
  ctx.restore()
}

function drawMap(c, atlas, sim) {
  const ctx = c.getContext('2d')
  ctx.setTransform(1, 0, 0, 1, 180, 180)
  ctx.clearRect(-180, -180, 360, 360)
  ctx.save()
  circle(ctx, 0, 0, 168, '#193952')
  ctx.clip()
  ctx.rotate(-sim.yaw)
  const scale = sim.free ? 0.112 : 0.177
  const x = (WEST - sim.x) * scale,
    z = (SOUTH - (H - 1) * CELL - sim.z) * scale
  ctx.globalAlpha = 0.9
  ctx.drawImage(atlas, x, z, (W - 1) * CELL * scale, (H - 1) * CELL * scale)
  ctx.globalAlpha = 1
  const airfieldX = (field.x - sim.x) * scale,
    airfieldY = (-field.north - sim.z) * scale
  ctx.fillStyle = '#a5af92'
  ctx.fillRect(airfieldX - 106 * scale, airfieldY - field.length * scale, 272 * scale, field.length * scale)
  ctx.fillStyle = '#3b4754'
  ctx.fillRect(airfieldX - 28 * scale, airfieldY - field.length * scale, 56 * scale, field.length * scale)
  if (sim.landing) {
    ctx.fillStyle = gold
    for (let i = 0; i < 42; i++)
      ctx.fillRect((axis(sim.plane) - sim.x) * scale - 1.6, airfieldY + scale * (32 * i - 80), 3.2, 2.1)
  }
  if (!sim.free) {
    ctx.beginPath()
    for (const g of gates) ctx.lineTo((g.x - sim.x) * scale, (g.z - sim.z) * scale)
    ctx.lineWidth = 4
    ctx.setLineDash([6, 8])
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#ffffffbc'
    ctx.stroke()
    ctx.setLineDash([])
    const next = gates[sim.index + 1]
    if (next) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.lineTo((next.x - sim.x) * scale, (next.z - sim.z) * scale)
      ctx.strokeStyle = trackColor
      ctx.lineWidth = 4.5
      ctx.stroke()
    }
    for (let i = 1; i <= total; i++) {
      const g = gates[i],
        tx = (g.x - sim.x) * scale,
        ty = (g.z - sim.z) * scale
      if (Math.hypot(tx, ty) > 179) continue
      const active = sim.index + 1 === i
      circle(ctx, tx, ty, active ? 10 : 6, '#233c4b', active ? trackColor : '#ffffffda', active ? 5 : 3)
    }
  }
  ctx.restore()
  circle(ctx, 0, 0, 165, null, '#0c223c77', 7)
  circle(ctx, 0, 0, 169, null, '#ffffffcd', 2.4)
  ctx.save()
  ctx.rotate(-sim.yaw)
  for (let i = 0; i < 36; i++) {
    ctx.fillStyle = i % 9 === 0 ? '#ffffffec' : '#ffffff81'
    ctx.fillRect(-1.5, -166, 3, i % 9 === 0 ? 10 : 5)
    ctx.rotate(tau / 36)
  }
  ctx.restore()
  const nx = -Math.sin(sim.yaw) * 135,
    ny = -Math.cos(sim.yaw) * 135
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff'
  ctx.font = '750 23px Inter, sans-serif'
  ctx.fillText('N', nx, ny + 8)
  const cone = ctx.createLinearGradient(0, -95, 0, 0)
  cone.addColorStop(1, '#ffffff44')
  cone.addColorStop(0, '#ffffff00')
  ctx.fillStyle = cone
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(-56, -90)
  ctx.lineTo(56, -90)
  ctx.fill()
  planeIcon(ctx, 0, 0, 1.77)
}

function drawTape(c, yaw) {
  const w = c.clientWidth
  if (!w) return
  if (c.width !== w * 2) {
    c.width = w * 2
    c.height = 86
  }
  const ctx = c.getContext('2d')
  ctx.setTransform(2, 0, 0, 2, w, 0)
  ctx.clearRect(-w * 0.5, 0, w, 43)
  ctx.textAlign = 'center'
  for (let i = -36; i < 36; i++) {
    const dx = (wrap(i * 5 * DEG - yaw) / DEG) * (w / 117)
    if (Math.abs(dx) > w * 0.5) continue
    const big = i % 9 === 0,
      mid = i % 3 === 0
    ctx.fillStyle = big ? '#fff' : mid ? '#ffffffeb' : '#ffffffab'
    const len = big ? 10 : mid ? 8 : 4
    ctx.fillRect(Math.round(dx) - 0.75, 29 - len, 1.5, len)
    if (big) {
      ctx.font = '750 12px Inter, sans-serif'
      ctx.fillText(cardinal[(i / 9 + 8) % 8], dx, 14)
    } else if (mid && w > 206) {
      ctx.font = '540 10px Inter, sans-serif'
      ctx.fillText(String((i * 5 + 360) % 360).padStart(3, '0'), dx, 14)
    }
  }
  ctx.beginPath()
  ctx.moveTo(0, 29)
  ctx.lineTo(-5.4, 39)
  ctx.lineTo(5.4, 39)
  ctx.closePath()
  ctx.fillStyle = gold
  ctx.fill()
}

function flightPath(sim, cam, enabled) {
  const marker = by('director')
  if (!enabled) {
    show(marker, false)
    return
  }
  const dir = vectorPoint.set(
    Math.sin(sim.yaw) * Math.cos(sim.pitch),
    Math.sin(sim.pitch),
    -Math.cos(sim.yaw) * Math.cos(sim.pitch),
  )
  const gate = gates[sim.index + 1]
  let ahead = 450,
    linedUp = false
  if (gate && !sim.free) {
    const dot = dir.x * gate.nx + dir.y * gate.ny + dir.z * gate.nz
    const dx = gate.x - sim.x,
      dy = gate.y - sim.y,
      dz = gate.z - sim.z
    const hit = (dx * gate.nx + dy * gate.ny + dz * gate.nz) / dot
    if (hit > 0 && hit < 1600) {
      ahead = Math.max(80, hit)
      linedUp = Math.hypot(dx - dir.x * hit, dy - dir.y * hit, dz - dir.z * hit) < gate.radius
    }
  }
  dir.multiplyScalar(ahead).add(sim).applyMatrix4(cam.matrixWorldInverse)
  const facing = dir.z < 0
  dir.applyMatrix4(cam.projectionMatrix)
  if (!facing || Math.abs(dir.x) > 0.95 || Math.abs(dir.y) > 0.85) {
    show(marker, false)
    return
  }
  show(marker, true)
  marker.style.left = (dir.x + 1) * innerWidth * 0.5 + 'px'
  marker.style.top = (1 - dir.y) * innerHeight * 0.5 + 'px'
  marker.classList.toggle('on-line', linedUp)
}

function guide(sim, cam, settings) {
  const target = by('target'),
    pointer = by('pointer')
  const gate = gates[sim.index + 1]
  if (!gate || sim.free) {
    show(target, false)
    show(pointer, false)
    return
  }
  const w = innerWidth,
    h = innerHeight
  const d = distance(gate, sim)
  gatePoint.set(gate.x, gate.y, gate.z)
  eyePoint.copy(gatePoint).applyMatrix4(cam.matrixWorldInverse)
  gatePoint.project(cam)
  const x = ((gatePoint.x + 1) * w) / 2,
    y = ((1 - gatePoint.y) * h) / 2
  const r = (gate.radius * h) / (2 * Math.tan((cam.fov * DEG) / 2) * Math.max(1, -eyePoint.z))
  const onScreen = eyePoint.z < 0 && x > 30 && x < w - 30 && y > 38 && y < h - 28
  const labelY = y - r * 1.126 - 1
  const top = by('notice').hidden ? 139 : 207
  const clear = labelY > (Math.abs(x - w * 0.5) < 166 ? top : 108)
  show(target, onScreen && clear && d > 70)
  if (!target.hidden) {
    target.style.left = Math.round(x) + 'px'
    target.style.top = Math.round(labelY) + 'px'
    write(by('distance'), lengthText(d, settings.imperial))
  }
  show(pointer, !onScreen && d > gate.radius)
  if (!pointer.hidden) {
    const phi = eyePoint.z > 0 ? Math.sign(eyePoint.x || 1) * 1.99 : Math.atan2(eyePoint.x, eyePoint.y)
    const vx = Math.sin(phi),
      vy = -Math.cos(phi)
    const gap = h < 530 ? 72 : w < 640 ? 133 : 27 + Math.min(186, h * 0.172)
    const t = Math.min(
      (w * 0.5 - 37) / Math.abs(vx),
      (h * 0.5 - (vy > 0 ? gap : Math.min(125, gap))) / Math.abs(vy),
    )
    pointer.style.left = w * 0.5 + t * vx + 'px'
    pointer.style.top = h * 0.5 + t * vy + 'px'
    pointer.firstElementChild.style.transform = 'rotate(' + phi + 'rad)'
  }
}

export function makeHud(map) {
  const atlas = mapTexture(map)
  const tag = by('toast'),
    notice = by('notice')
  let toastEnd = 0,
    lastPaint = -500,
    lastHeading = NaN,
    lastAlert = '',
    lastHints = ''
  function toast(message, symbol = 'check', seconds = 2) {
    tag.innerHTML = icon(symbol) + message
    show(tag, true)
    toastEnd = performance.now() + seconds * 1000
  }
  function draw(sim, settings, cam, state, touch, now) {
    const imp = settings.imperial
    if (now > toastEnd) show(tag, false)
    if (now - lastPaint > 82 || (state === 'ready' && lastPaint < 0)) {
      drawMap(by('map'), atlas, sim)
      lastPaint = now
    }
    if (
      !Number.isFinite(lastHeading) ||
      lastHeading !== sim.yaw ||
      by('tape').width !== by('tape').clientWidth * 2
    ) {
      drawTape(by('tape'), sim.yaw)
      lastHeading = sim.yaw
      write(by('heading-value'), heading(sim.yaw))
    }
    write(
      by('goal'),
      sim.onGround ? 'Landed' : sim.landing ? 'Approach' : sim.free ? 'Free flight' : 'Checkpoint',
    )
    write(by('goal-total'), sim.free ? '' : ' / ' + total)
    by('progress-line').style.setProperty(
      '--completion',
      sim.free ? '100%' : Math.max(1.7, (100 * sim.index) / total) + '%',
    )
    write(
      by('next'),
      sim.landing
        ? isFloat(sim.plane)
          ? 'Water'
          : 'RWY 36'
        : sim.free
          ? lengthText(sim.travel, imp)
          : pad(Math.min(total, sim.index + 1)),
    )
    write(by('aircraft-name'), sim.plane.name)
    write(by('location'), sim.landing ? 'Cape Solara' : sim.free ? 'Solara Coast' : regionAt(sim.index))
    write(by('airspeed'), speed(sim.speed, imp))
    write(by('speed-unit'), imp ? 'MPH' : 'KM/H')
    write(by('altitude'), altitude(sim.y, imp))
    write(by('alt-unit'), imp ? 'FT' : 'M')
    const power = Math.round(sim.throttle * 100) + '%'
    write(by('power'), power)
    by('fill').style.width = power
    const flying = state === 'flying'
    if (flying) {
      if (!by('clock').lastElementChild) by('clock').innerHTML = icon('time') + '<span></span>'
      write(by('clock').lastElementChild, clock(sim.elapsed))
    }
    flightPath(
      sim,
      cam,
      flying &&
        !sim.auto &&
        settings.director &&
        !sim.recovery &&
        (!sim.free || sim.landing) &&
        !sim.onGround,
    )
    show(by('clock'), flying && !sim.free)
    show(by('auto-indicator'), sim.auto)
    const damage = sim.damage
    const fault = by('fault')
    show(fault, flying && damage.worst > 0 && !sim.recovery)
    if (!fault.hidden) {
      for (const [part, id] of [
        [damage.left, 'wing-left'],
        [damage.right, 'wing-right'],
        [damage.body, 'fuselage'],
      ]) {
        by(id).style.fill = part.lost ? '#ff533d' : part.level ? '#ffcd3c' : '#d5e0e8'
      }
      const section = damage.left.lost ? 'left' : damage.right.lost ? 'right' : damage.last.section
      const part = damage[section]
      write(
        by('fault-name'),
        (section === 'body' ? 'Airframe' : section === 'left' ? 'Left wing' : 'Right wing') +
          (part.lost ? ' lost' : part.level > 0.39 ? ' damaged' : ' scuffed'),
      )
      write(by('fault-action'), touch ? 'Tap to repair at last gate' : 'R  /  Repair at last gate')
      fault.classList.toggle('severe', part.lost)
    }
    let alert =
      sim.rejoin > 0
        ? 'Autopilot · Turning back'
        : sim.missed
          ? 'Missed gate'
          : sim.stall > 0.32
            ? 'Low speed · Increase throttle'
            : sim.low
              ? 'Pull up'
              : sim.y > 3350
                ? 'Altitude limit'
                : Math.abs(sim.x) > 9650 || sim.z > 5550 || sim.z < -25700
                  ? 'Leaving the islands'
                  : ''
    if (sim.landing && !alert && !sim.onGround) {
      const remain = field.north + 160 + sim.z
      const agl = sim.y - surface(sim.plane) - gearHeight(sim.plane)
      const dev = agl - Math.max(0, remain) * 0.065
      const hudLabel = sim.auto
        ? 'Autoland'
        : dev > 6
          ? 'High · Lower nose'
          : dev < -6
            ? 'Low · Raise nose'
            : agl < 8
              ? 'Flare · Level out'
              : 'On glide path'
      alert = hudLabel + ' · ' + lengthText(Math.max(0, remain), imp)
    }
    if (sim.onGround)
      alert = touch
        ? 'Hold + and pull up to take off'
        : 'Shift · Throttle up   /   ' + (settings.invert ? 'S' : 'W') + ' · Lift off'
    if (sim.danger && !sim.onGround && !sim.landing) alert = 'Pull up'
    if (damage.last && sim.elapsed - damage.last.elapsed < 2.6 && !sim.danger && !sim.missed)
      alert =
        damage.left.lost || damage.right.lost
          ? 'Counter-bank ' + (damage.left.lost ? 'right' : 'left')
          : damage.last.level > 0.39
            ? 'Check roll control'
            : 'Surface damage'
    notice.classList.toggle('critical', sim.danger || sim.stall > 0.32)
    show(notice, !!alert && flying && !sim.recovery)
    guide(sim, cam, settings)
    if (alert !== lastAlert) {
      notice.innerHTML = alert + (sim.missed ? ' <button data-action="recover">Return · R</button>' : '')
      lastAlert = alert
    }
    show(by('touch'), flying && touch && !sim.auto)
    const showHints =
      tag.hidden &&
      flying &&
      !touch &&
      !sim.auto &&
      settings.hints &&
      !damage.worst &&
      sim.elapsed < 14 &&
      !alert &&
      settings.camera !== 'cockpit'
    show(by('hints'), showHints)
    const hintKey = settings.input + Math.floor(sim.elapsed / 7)
    if (showHints && lastHints !== hintKey) {
      lastHints = hintKey
      const hints =
        sim.elapsed >= 7
          ? [
              ['Shift', 'Faster'],
              ['Space', 'Slower'],
              ['Q', 'E', 'Yaw'],
            ]
          : settings.input === 'mouse'
            ? [
                ['Mouse', 'Steer'],
                ['M', 'Sound'],
                ['V', 'Autopilot'],
              ]
            : [
                ['W', 'S', 'Pitch'],
                ['A', 'D', 'Bank'],
                ['Q', 'E', 'Yaw'],
              ]
      by('hints').innerHTML = hints
        .map(
          (a) =>
            `<span>${a
              .slice(0, -1)
              .map((k) => `<kbd>${k}</kbd>`)
              .join('')}${a.at(-1)}</span>`,
        )
        .join('')
    }
  }
  function chart(sim, c, selected = null) {
    const width = (c.width = 900),
      height = (c.height = 1380)
    const ctx = c.getContext('2d')
    const s = 0.05856
    ctx.drawImage(
      atlas,
      width / 2 + WEST * s,
      1304 + (SOUTH - (H - 1) * CELL) * s,
      atlas.width * CELL * 2 * s,
      atlas.height * CELL * 2 * s,
    )
    ctx.strokeStyle = '#ecf4ff19'
    ctx.lineWidth = 2
    for (let i = 0; i < 16; i++) {
      ctx.beginPath()
      ctx.moveTo(0, 1304 - i * 100)
      ctx.lineTo(width, 1304 - i * 100)
      ctx.moveTo(i * 100 + 50, 0)
      ctx.lineTo(i * 100 + 50, height)
      ctx.stroke()
    }
    const p = (g) => [width / 2 + g.x * s, 1304 + g.z * s]
    // The airport extends beyond the goal. The parallel dotted line is the water lane.
    const [stripX, stripY] = p({ x: field.x, z: -field.north })
    ctx.fillStyle = '#061d2b'
    ctx.fillRect(stripX - 5, stripY - field.length * s, 10, field.length * s)
    ctx.fillStyle = '#e3f2f8'
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(stripX - 2, stripY - i * 10 - 6, 4, 6)
      ctx.fillRect(stripX + 15, stripY - i * 10 - 5, 3, 3)
    }
    ctx.lineWidth = 5
    ctx.lineJoin = 'round'
    ctx.strokeStyle = trackColor
    ctx.beginPath()
    for (const g of gates) ctx.lineTo(...p(g))
    ctx.stroke()
    for (let i = 1; i < gates.length; i++)
      circle(ctx, ...p(gates[i]), 6, !sim.free && i <= sim.index ? '#69ffcf' : gold, '#113242', 2)
    if (selected !== null) {
      ctx.lineWidth = 5
      ctx.strokeStyle = '#ffecb3'
      ctx.beginPath()
      ctx.arc(
        ...(selected === 'landing' ? [stripX, stripY - 40] : p(gates[selected])),
        selected === 'landing' ? 24 : 19,
        0,
        tau,
      )
      ctx.stroke()
    }
    for (let i = 0; i < gates.length; i++) {
      if (i > 0 && regionAt(i) === regionAt(i - 1)) continue
      const [x, y] = p(gates[i])
      const shift = x > width * 0.5 ? -1 : 1
      // Allow for tight hairpins where both sides cross the same map latitude.
      const neighbours = gates
        .map(p)
        .filter(([, h]) => Math.abs(h - y) < 43)
        .map(([v]) => v)
      const anchor = shift > 0 ? Math.max(...neighbours) : Math.min(...neighbours)
      ctx.fillStyle = i === selected ? gold : 'white'
      ctx.textAlign = shift > 0 ? 'left' : 'right'
      ctx.font = '680 32px Inter, sans-serif'
      ctx.shadowColor = '#081728'
      ctx.shadowBlur = 6
      ctx.lineWidth = 5
      ctx.strokeStyle = '#09263764'
      ctx.strokeText(regionAt(i), anchor + shift * 42, y + 10)
      ctx.fillText(regionAt(i), anchor + shift * 42, y + 10)
    }
    planeIcon(ctx, ...p(sim), 2.02, sim.yaw)
  }
  return { draw, toast, chart }
}
