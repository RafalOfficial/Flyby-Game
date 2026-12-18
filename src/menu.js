import { by, show, write, clock, speed, icon, lengthText, pad, silhouette } from './ui.js'
import { aircraft, regions, total, courseLength, regionAt } from './flight.js'
import { savedFlight, best } from './profile.js'

const button = (action, label, symbol = '', css = 'row-button', value = '') =>
  `<button class="${css}" data-action="${action}" data-value="${value}">${symbol ? icon(symbol) : ''}${label}</button>`
const item = (title, content, below = '') =>
  `<div class="row"><div><strong>${title}</strong>${below ? `<small>${below}</small>` : ''}</div>${content}</div>`
const section = (title) => `<h2 class="eyebrow">${title}</h2>`
const toggle = (title, key, on, info = '') =>
  item(
    title,
    `<button class="switch" aria-label="${title}" role="switch" aria-checked="${!!on}" data-action="toggle" data-value="${key}"><b>${on ? 'On' : 'Off'}</b><span></span></button>`,
    info,
  )
const selector = (title, key, current, values) =>
  item(
    title,
    `<label class="picker"><select data-set="${key}" aria-label="${title}">${values.map(([id, text]) => `<option value="${id}" ${current === id ? 'selected' : ''}>${text}</option>`).join('')}</select>${icon('down')}</label>`,
  )
const choices = (key, value, list) =>
  `<div class="choices">${list.map(([id, label]) => `<button data-action="choose" data-value="${key}:${id}" aria-pressed="${value === id}">${label}</button>`).join('')}</div>`
const range = (title, key, value, min, max) =>
  item(
    title,
    `<div class="range"><input aria-label="${title}" type="range" min="${min}" max="${max}" step="1" value="${Math.round(value * 100)}" data-set="${key}"><span>${Math.round(value * 100)}%</span></div>`,
  )
const line = (name, action, symbol, value = '') =>
  button(
    action,
    `<span>${name}${value ? `<small>${value}</small>` : ''}</span>${icon('right')}`,
    symbol,
    'link-row',
  )
const palettes = [
  ['#ff4818', 'Vermilion'],
  ['#efb021', 'Sunflower'],
  ['#fff5df', 'Pearl'],
  ['#1eaa8e', 'Jade'],
  ['#2878df', 'Cobalt'],
  ['#924dda', 'Iris'],
  ['#e23970', 'Berry'],
  ['#748799', 'Steel'],
  ['#28384a', 'Midnight'],
]
function colors(game) {
  const { plane } = game.sim
  const pick = game.settings.colors[plane.id] || plane.color
  return `<div class="palette" role="group" aria-label="Aircraft color">${palettes
    .map(
      ([color, name]) =>
        `<button title="${name}" aria-label="${name}" aria-pressed="${color === pick}" data-action="paint" data-value="${color}" style="--paint:${color}"></button>`,
    )
    .join('')}
    <label class="custom" title="Custom color"><input type="color" aria-label="Custom color" data-set="paint" value="${pick}"></label></div>`
}
const climates = [
  ['clear', 'Daylight'],
  ['gold', 'Golden hour'],
  ['dusk', 'Dusk'],
  ['haze', 'Sea mist'],
]
function flight(game) {
  const { settings: s, sim } = game
  return (
    `<button class="link-row aircraft-row" data-action="hangar">
      ${silhouette(sim.plane.id)}<span>${sim.plane.name}<small>${sim.plane.type}</small></span>${icon('right')}
    </button>` +
    section('Paint') +
    colors(game) +
    section('Camera') +
    choices('camera', s.camera, [
      ['chase', 'Chase'],
      ['wide', 'Wide'],
      ['cockpit', 'Cockpit'],
    ]) +
    `<div class="group">${sim.onGround ? item('Autopilot', 'Available in flight') : toggle('Autopilot', 'auto', sim.auto, sim.landing ? 'Flies the approach and lands · V' : 'Follows the route · V')}
    ${toggle('Scenic cruise', 'scenic', s.scenic, 'Slower start and autopilot speed')}
    ${selector('Sky', 'weather', s.weather, climates)}
    ${line('Flight plan', 'route', 'route', sim.free ? 'Free flight' : regionAt(sim.index) + ' · ' + pad(sim.index) + ' / 60')}
    ${line('Photo mode', 'photo', 'photo')}</div>`
  )
}
function controls(game) {
  const s = game.settings
  const keyLegend = [
    [s.invert ? 'Nose down / up' : 'Nose up / down', 'W', 'S'],
    ['Bank left / right', 'A', 'D'],
    ['Rudder left / right', 'Q', 'E'],
    ['Throttle up / down', 'Shift', 'Space'],
    ['Change camera', 'C'],
    ['Autopilot', 'V'],
    ['Return to checkpoint', 'R'],
    ['Look around / zoom', 'Drag', 'Wheel'],
    ['Hangar / flight plan', 'B', 'G'],
    ['Hide instruments', 'H'],
    ['Photo mode', 'O'],
    ['Mute / fullscreen', 'M', 'F'],
    ['Pause or resume', 'Tab', 'Esc'],
  ]
  return (
    choices('input', s.input, [
      ['keyboard', 'Keyboard'],
      ['mouse', 'Mouse steering'],
    ]) +
    `<p class="note">${s.input === 'mouse' ? 'Move away from the screen centre to steer. Return to the centre to level out. Right-drag to look around.' : 'Use the arrows or W A S D to fly. Release to level out. Use short taps for small corrections.'}</p>` +
    range('Sensitivity', 'sensitivity', s.sensitivity, 35, 180) +
    toggle('Invert pitch', 'invert', s.invert) +
    toggle('Hold attitude', 'trim', s.trim, 'Retain pitch and bank on release. Press L to level.') +
    toggle(
      'Flight-path marker',
      'director',
      s.director,
      'Turns green when your current line clears the gate',
    ) +
    toggle('Control hints', 'hints', s.hints) +
    toggle('Haptic feedback', 'haptics', s.haptics, 'On supported phones and controllers') +
    selector('Touch controls', 'touch', s.touch, [
      ['auto', 'Automatic'],
      ['on', 'On'],
      ['off', 'Off'],
    ]) +
    section('Keyboard shortcuts') +
    keyLegend
      .map(([name, ...codes]) =>
        item(name, `<div class="keys">${codes.map((c) => `<kbd>${c}</kbd>`).join('')}</div>`),
      )
      .join('') +
    section('Gamepad') +
    `<p class="note">Steer with the left stick and look with the right. Use the triggers for throttle, bumpers for rudder, A to start, Y for camera, X for autopilot and B to recover.</p>`
  )
}
function display(game) {
  const s = game.settings
  return (
    selector('Graphics', 'quality', s.quality, [
      ['auto', 'Auto'],
      ['low', 'Low'],
      ['medium', 'Medium'],
      ['high', 'High'],
      ['ultra', 'Ultra'],
    ]) +
    selector(
      'Frame limit',
      'cap',
      s.cap,
      [30, 45, 60, 90, 120, 144, 0].map((v) => [v, v ? v + ' FPS' : 'Unlimited']),
    ) +
    toggle('Adaptive resolution', 'adaptive', s.adaptive, 'Adjusts detail to keep flight smooth') +
    toggle('Show FPS', 'showFPS', s.showFPS) +
    toggle('Fullscreen', 'fullscreen', !!document.fullscreenElement) +
    section('Instruments') +
    toggle('Moving map', 'showMap', s.showMap) +
    toggle('Level camera', 'levelCamera', s.levelCamera, 'Keeps the horizon steady when banking') +
    selector('Units', 'imperial', s.imperial, [
      [false, 'Metric'],
      [true, 'Imperial'],
    ]) +
    section('Audio') +
    toggle('Sound', 'sound', !s.muted) +
    range('Volume', 'volume', s.volume, 0, 100)
  )
}
function hangar(game) {
  const { sim, settings } = game
  const f = sim.plane,
    idx = aircraft.indexOf(f)
  const stat = (label, value) => `<div><div class="eyebrow">${label}</div><b>${value}</b></div>`
  return `<div class="plane-picker">
    <div class="eyebrow">${pad(idx + 1)} / ${pad(aircraft.length)} &nbsp; · &nbsp; ${f.type}</div>
    <div class="picker-title"><h2>${f.name}</h2>
      <button class="round" data-action="previous" aria-label="Previous aircraft">${icon('left')}</button>
      <button class="round" data-action="next" aria-label="Next aircraft">${icon('right')}</button>
    </div>
    <p class="note">${f.desc}</p>
    <div class="stats">
      ${stat('Cruise', speed(sim.cruise, settings.imperial) + (settings.imperial ? ' mph' : ' km/h'))}
      ${stat('Top speed', speed(f.max, settings.imperial) + (settings.imperial ? ' mph' : ' km/h'))}
      ${stat('Span', settings.imperial ? (f.span * 3.28084).toFixed(1) + ' ft' : f.span.toFixed(1) + ' m')}
    </div>
    ${section('Paint')}${colors(game)}
    ${section('Fleet')}
    <div class="fleet">${aircraft.map((a) => `<button data-action="aircraft" data-value="${a.id}" aria-pressed="${a === f}"><span class="plane-chip" style="color:${settings.colors[a.id] || a.color}">${silhouette(a.id)}</span>${a.name}<small>${a.type}</small>${a === f ? icon('check') : ''}</button>`).join('')}</div></div>`
}
function route(game) {
  const slot = savedFlight()
  const { sim } = game
  const metric = game.settings.imperial ? '20 mi' : '32.2 km'
  const pace = speed(sim.cruise, game.settings.imperial) + (game.settings.imperial ? ' mph' : ' km/h')
  let html = `<h2 class="route-title">Solara Coast</h2><p class="note">${metric} &nbsp; · &nbsp; 60 checkpoints &nbsp; · &nbsp; ${Math.round(courseLength / sim.cruise / 60)} min at ${pace}</p>`
  if (slot && (!sim.elapsed || sim.free))
    html += line(
      'Continue from gate ' + pad(slot.index),
      'continue',
      'flag',
      regionAt(slot.index) + ' · ' + clock(slot.elapsed),
    )
  const record = best(sim).time
  if (record) html += item('Best · ' + sim.plane.name, clock(record))
  html += section('Choose a starting point')
  html += regions
    .map(
      ([i, name]) =>
        `<button class="route-row" data-action="region" data-value="${i}"><span>${pad(i + 1)}</span>${name}${icon('right')}</button>`,
    )
    .join('')
  html +=
    section('Explore') +
    line('Free flight', 'free', 'aircraft', 'Fly without gates or a timer') +
    line(
      'Landing practice',
      'landing',
      'down',
      sim.plane.id === 'marlin' ? 'Water lane · Cape Solara' : 'Runway 36 · Cape Solara',
    )
  return html
}
function finish(game) {
  const { sim, settings } = game
  const result = game.result
  return (
    `<div class="finish"><div class="medal">${icon('flag')}</div>
    <h2>Solara Coast</h2><p class="note">${sim.plane.name} · ${lengthText(sim.travel, settings.imperial)}</p>
    <strong>${clock(sim.elapsed)}</strong>
    <div class="eyebrow">${result.newBest ? 'Personal best' : sim.assisted ? 'Autopilot assisted' : sim.bestEligible ? 'Finish time' : 'Practice flight'}</div></div>` +
    item('Checkpoints flown', sim.index - sim.startIndex + ' / ' + (total - sim.startIndex)) +
    item('Centre passes', sim.centres) +
    item('Recoveries', sim.retries) +
    (result.time ? item('Best in this aircraft', clock(result.time)) : '') +
    line('Keep flying', 'explore', 'aircraft')
  )
}
const categories = [
  ['flight', 'Flight', 'aircraft'],
  ['controls', 'Controls', 'keyboard'],
  ['display', 'Display', 'screen'],
]
const views = { flight, controls, display, hangar, route, finish }
const titles = {
  hangar: 'Hangar',
  route: 'Flight plan',
  finish: 'Flight complete',
  photo: 'Photo mode',
  confirm: 'Restart flight?',
  intermission: 'Replay paused',
}
export function buildMenu(game, keep = false) {
  const type = game.modal
  const overlay = by('overlay')
  show(overlay, !!type)
  if (!type) return
  const area = by('options'),
    foot = by('foot')
  const old = keep ? area.scrollTop : 0
  const selected = document.activeElement
  const focusKey =
    keep && selected?.closest('#panel')
      ? ['set', 'action', 'value'].map((k) => selected.dataset[k]).join('|')
      : null
  const resume = game.underlying === 'flying'
  const setup = categories.some(([k]) => k === type)
  show(by('context'), setup || type === 'confirm' || type === 'finish')
  show(by('pause-meta'), resume && setup)
  write(
    by('route-caption'),
    game.sim.landing
      ? 'Landing practice'
      : game.sim.free
        ? 'Free flight'
        : 'Gate ' + pad(Math.min(60, game.sim.index + 1)) + ' / 60',
  )
  write(by('context-label'), game.sim.free ? 'Solara Coast' : regionAt(game.sim.index))
  overlay.dataset.type = type
  write(by('menu-title'), titles[type] || (resume ? 'Flight paused' : 'Settings'))
  show(by('tabs'), setup)
  show(by('orbit-tip'), type === 'hangar' || type === 'photo')
  show(by('chart'), type === 'route')
  if (type === 'route') game.hud.chart(game.sim, by('chart-map'))
  if (setup)
    by('tabs').innerHTML = categories
      .map(
        ([id, label, symbol]) =>
          `<button data-action="tab" data-value="${id}" aria-pressed="${type === id}">${icon(symbol)}${label}</button>`,
      )
      .join('')
  area.innerHTML = views[type]?.(game) || ''
  if (type === 'intermission') {
    area.innerHTML = '<p class="note">Pick up at your last checkpoint with a repaired aircraft.</p>'
    foot.innerHTML =
      button('resume', 'Watch replay', 'play', 'glass') + button('recover', 'Rejoin now', 'reset', 'primary')
  } else if (type === 'confirm') {
    write(by('menu-title'), game.pending.label)
    area.innerHTML = game.pending.here
      ? `<p class="note">Keep flying from here with manual controls, no gates and no timer. Your saved checkpoint stays available.</p>`
      : `<p class="note">This ends the current flight. Your saved checkpoint stays available until you pass a gate on another route run.</p>`
    foot.innerHTML =
      button('close', 'Cancel', '', 'glass') + button('confirm', 'Continue', 'right', 'primary')
  } else if (type === 'finish') {
    foot.innerHTML = button('completed', 'Back to start', 'reset', 'primary')
  } else if (type === 'photo') {
    area.innerHTML = selector('Sky', 'weather', game.settings.weather, climates)
    foot.innerHTML =
      button('download', 'Save photo', 'download', 'primary') + button('close', 'Done', '', 'glass')
  } else if (!setup) {
    foot.innerHTML = button('close', type === 'hangar' ? 'Use aircraft' : 'Done', 'check', 'primary')
  } else {
    foot.innerHTML =
      (resume ? button('restart', 'Restart', 'reset', 'glass') : '') +
      button('resume', resume ? 'Resume flight' : 'Done', resume ? 'play' : 'check', 'primary')
  }
  area.scrollTop = old
  if (focusKey) {
    const target = [...overlay.querySelectorAll('input,button,select')].find(
      (el) => ['set', 'action', 'value'].map((k) => el.dataset[k]).join('|') === focusKey,
    )
    target?.focus({ preventScroll: true })
  } else if (!keep) by('panel').querySelector('[data-action="close"]').focus({ preventScroll: true })
}
