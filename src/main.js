import { loadAssets } from './assets.js'
import { Renderer } from './renderer.js'
import { Flight, aircraft, gates, total, step, regions, regionAt, clamp } from './flight.js'
import { Controls } from './input.js'
import { Ambience } from './audio.js'
import { makeHud } from './hud.js'
import { $, by, show, write, pad, actionIcon, setupIcons, silhouette } from './ui.js'
import { save, loadSettings, checkpoint, best, savedFlight } from './profile.js'
import { buildMenu } from './menu.js'
import { Cockpit } from './cockpit.js'

const cameras = ['chase', 'wide', 'cockpit']
const cameraLabels = ['Chase camera', 'Wide camera', 'Cockpit view']
const now = () => performance.now()

class Game {
  constructor() {
    this.settings = loadSettings()
    this.audio = new Ambience()
    this.state = 'loading'
    this.modal = ''
    this.stack = []
    this.hidden = false
    this.pausedDraw = false
    this.accumulator = 0
    this.next = 0
    this.frameCount = 0
    this.fps = 0
    this.fadeAfter = 0
    this.last = this.sampleStart = 0
    this.inputs = new Controls(this)
    this.cockpit = new Cockpit(by('cockpit'))
    this.loop = this.loop.bind(this)
    const options = by('options')
    const scrollEdge = () => {
      const state = options.scrollTop + options.clientHeight + 1 < options.scrollHeight ? 'more' : 'end'
      if (options.dataset.scroll !== state) options.dataset.scroll = state
    }
    options.addEventListener('scroll', scrollEdge, { passive: true })
    new ResizeObserver(scrollEdge).observe(options)
    new MutationObserver(scrollEdge).observe(options, { childList: true })
    window.addEventListener('resize', () => this.resize())
    document.addEventListener('fullscreenchange', () => {
      this.sync()
      this.resize()
      if (this.modal) buildMenu(this, true)
    })
    by('view').addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.onBlur()
      fatal('The graphics context was lost. Reload to return to your last checkpoint.')
    })
    by('panel').addEventListener('input', (e) => {
      const key = e.target.dataset.set
      if (e.target.type === 'range') {
        this.option(key, Number(e.target.value) / 100, false)
        write(e.target.nextElementSibling, e.target.value + '%')
      }
      if (e.target.type === 'color') this.paint(e.target.value, false)
    })
    by('panel').addEventListener('change', (e) => {
      const key = e.target.dataset.set
      if (e.target.tagName === 'SELECT') {
        const v = e.target.value
        this.option(key, key === 'cap' ? Number(v) : key === 'imperial' ? v === 'true' : v)
      }
      if (e.target.type === 'color') this.paint(e.target.value)
    })
    let activePoint = null
    const preview = (e) => {
      if (this.modal !== 'route') return
      const row = e.target.closest('[data-action="region"],[data-action="landing"]')
      const point =
        !row || e.type === 'pointerleave'
          ? null
          : row.dataset.action === 'region'
            ? Number(row.dataset.value)
            : 'landing'
      if (point !== activePoint) {
        this.hud.chart(this.sim, by('chart-map'), point)
        activePoint = point
      }
    }
    for (const event of ['pointerover', 'pointerleave', 'focusin'])
      by('panel').addEventListener(event, preview)
    by('panel').addEventListener('keydown', (e) => {
      if (e.code !== 'Tab') return
      const list = [...by('panel').querySelectorAll('button:not(:disabled),input,select')].filter(
        (el) => el.offsetWidth,
      )
      if (!list.length) return
      if (e.shiftKey && document.activeElement === list[0]) {
        e.preventDefault()
        list.at(-1).focus()
      } else if (!e.shiftKey && document.activeElement === list.at(-1)) {
        e.preventDefault()
        list[0].focus()
      }
    })
  }
  async boot() {
    setupIcons()
    if (!window.WebGL2RenderingContext || !document.createElement('canvas').getContext('webgl2'))
      throw Error('Flyby needs WebGL 2. Turn on graphics acceleration in a current browser, then reload.')
    const assets = await loadAssets((f) => {
      by('load-meter').style.width = f * 89 + '%'
      if (f > 0.57) write(by('loading-status'), 'Preparing aircraft')
    })
    this.renderer = new Renderer(by('view'), assets, this.settings)
    this.hud = makeHud(assets.map)
    this.sim = new Flight(assets.map.ground, (event, data) => this.event(event, data))
    this.sim.collision = this.renderer.scenery.collision
    this.sim.trees = this.renderer.forest
    this.sim.setPlane(aircraft.find((p) => p.id === this.settings.plane))
    this.sim.setScenic(this.settings.scenic)
    const slot = savedFlight()
    if (slot) this.sim.reset(slot.index)
    this.sim.trim = this.settings.trim
    this.renderer.configure(this.sim)
    by('load-meter').style.width = '94%'
    write(by('loading-status'), 'Lighting the coast')
    await document.fonts.ready
    // Prime the instrument artwork behind the loading screen. First-use
    // canvas rasterization is expensive on some graphics backends.
    this.cockpit.draw(this.sim, this.settings, now(), this.renderer.rig)
    await this.renderer.prepare(this.sim)
    write(by('loading-status'), 'Lining up the first gate')
    by('load-meter').style.width = '100%'
    this.state = 'ready'
    this.sync()
    this.draw(0, now())
    this.last = this.sampleStart = now()
    show(by('loader'), false)
    requestAnimationFrame(this.loop)
  }
  resize() {
    if (!this.renderer) return
    this.renderer.resize()
    this.pausedDraw = true
  }
  sync() {
    if (!this.renderer) return
    const s = this.settings,
      playing = this.state === 'flying'
    document.body.dataset.state = this.state
    document.body.dataset.camera = s.camera
    document.body.dataset.steering = s.input
    document.body.dataset.touch = this.inputs.touch
    document.body.dataset.crash = !!this.sim.crash
    document.body.dataset.clear = this.hidden || this.modal === 'photo' || !!this.sim.crash
    show(by('hud'), !this.modal && !this.hidden && !this.sim.crash)
    show(by('replay'), !!this.sim.crash && !this.modal && !this.hidden)
    show(by('launch'), this.state === 'ready')
    show(by('radar'), s.showMap)
    show(by('fps'), s.showFPS && !this.modal && !this.hidden && this.fps > 0 && !this.sim.crash)
    show(
      by('cockpit'),
      !this.sim.crash &&
        s.camera === 'cockpit' &&
        this.state !== 'ready' &&
        this.modal !== 'hangar' &&
        this.modal !== 'photo',
    )
    if (!by('hud').hidden) {
      actionIcon(
        '#menu-button',
        playing ? 'pause' : 'gear',
        playing ? 'Pause and settings (Tab / Esc)' : 'Settings (Tab / Esc)',
      )
      actionIcon('[data-action="sound"]', s.muted ? 'mute' : 'sound', s.muted ? 'Unmute (M)' : 'Mute (M)')
      actionIcon(
        '[data-action="fullscreen"]',
        document.fullscreenElement ? 'shrink' : 'expand',
        document.fullscreenElement ? 'Exit fullscreen (F)' : 'Fullscreen (F)',
      )
    }
    const resume = savedFlight()
    write(by('fly-label'), this.sim.free ? 'Free flight' : resume ? 'Continue flight' : 'Start flight')
    if (this.state === 'ready') {
      const mark = by('chosen-mark')
      mark.innerHTML = silhouette(this.sim.plane.id)
      write(by('coast-length'), s.imperial ? '20 mi' : '32.2 km')
      write(by('course-meta'), resume ? 'Gate ' + pad(resume.index + 1) + ' / 60' : '60 gates')
    }
    this.pausedDraw = true
  }
  open(type, push = true) {
    if (this.sim.crash) type = 'intermission'
    if (!this.modal) {
      this.underlying = this.state
      this.state = 'paused'
      this.inputs.clear()
      this.audio.silence()
    }
    if (this.modal && push) this.stack.push(this.modal)
    this.modal = type
    if (type === 'hangar') {
      this.renderer.rig.reset()
      this.renderer.rig.hangarAngle = -2.4
    }
    if (type === 'photo') this.renderer.rig.reset()
    this.sync()
    buildMenu(this)
  }
  close(all = false) {
    if (this.modal === 'finish') return
    if (this.modal === 'hangar' || this.modal === 'photo') this.renderer.rig.reset()
    if (this.stack.length && !all) {
      this.open(this.stack.pop(), false)
      return
    }
    this.stack = []
    this.modal = ''
    this.state = this.underlying || 'ready'
    this.last = now()
    this.next = 0
    this.frameCount = 0
    this.sampleStart = this.last
    this.inputs.clear()
    this.sync()
    buildMenu(this)
    document.activeElement?.blur()
  }
  onBlur() {
    this.inputs.clear()
    if (this.state === 'flying') this.open('flight')
    this.audio.silence()
  }
  option(key, value, rebuild = true) {
    this.settings[key] = value
    save('options', this.settings)
    if (key === 'quality' || key === 'adaptive' || key === 'cap') {
      this.renderer.fidelity.reset()
      this.resize()
    }
    if (key === 'camera') this.renderer.rig.reset()
    if (key === 'scenic') this.sim.setScenic(value)
    if (key === 'trim') {
      this.sim.trim = value
      this.sim.level()
    }
    if (key === 'cap') this.next = 0
    if (key === 'weather') {
      this.renderer.sky.change(value)
      this.renderer.refresh = true
    }
    if (key === 'volume') this.audio.prepare()
    this.audio.update(this.sim, this.settings, this.state === 'flying')
    this.sync()
    if (rebuild && this.modal) buildMenu(this, true)
    if (
      rebuild &&
      this.modal &&
      typeof value === 'boolean' &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const control = by('options').querySelector('[role=switch][data-value="' + key + '"] span')
      control?.animate(
        [
          { translate: (value ? -18 : 18) + 'px 0', opacity: 0.25 },
          { translate: '0px 0', opacity: 1 },
        ],
        { duration: 226, easing: 'cubic-bezier(.16,.88,.24,1)' },
      )
    }
  }
  paint(value, rebuild = true) {
    this.settings.colors[this.sim.plane.id] = value
    this.renderer.air.select(this.sim.plane, value)
    this.option('colors', this.settings.colors, rebuild)
  }
  aircraft(id) {
    const plane = aircraft.find((p) => p.id === id)
    if (!plane) return
    this.sim.setPlane(plane)
    this.renderer.air.select(plane, this.settings.colors[id] || plane.color)
    this.option('plane', id)
  }
  launch(index, free = false, slot = null, ready = false, landing = false) {
    const sim = this.sim
    sim.reset(index, free, landing)
    if (slot) {
      sim.elapsed = slot.elapsed
      sim.startIndex = clamp(Math.trunc(slot.startIndex) || 0, 0, slot.index)
      sim.assisted = slot.assisted
      sim.travel = slot.travel
      sim.centres = slot.centres
      sim.retries = slot.retries
      sim.bestEligible = false
    }
    if (slot || index > 0 || ready) this.renderer.rig.reset()
    this.activate(ready)
    if (slot) this.hud.toast('Resumed at checkpoint ' + pad(index), 'flag')
  }
  explore() {
    this.sim.explore()
    this.activate(false)
  }
  activate(ready) {
    this.audio.reset()
    this.state = this.underlying = ready ? 'ready' : 'flying'
    this.modal = ''
    this.stack = []
    this.hidden = false
    this.inputs.clear()
    this.accumulator = 0
    this.fadeAfter = 0
    this.last = now()
    this.next = 0
    this.sampleStart = this.last
    this.frameCount = 0
    this.renderer.refresh = true
    this.resize()
    show(by('toast'), false)
    show(by('impact'), false)
    by('fade').style.opacity = 0
    this.sync()
    buildMenu(this)
    document.activeElement?.blur()
  }
  move(index, free = false, landing = false, here = false) {
    if (this.underlying === 'flying' && this.sim.elapsed > 2) {
      this.pending = {
        index,
        free,
        landing,
        here,
        label: landing
          ? 'Start landing practice?'
          : here
            ? 'Switch to free flight?'
            : index
              ? 'Move to ' + regionAt(index) + '?'
              : 'Restart flight?',
      }
      this.open('confirm')
    } else if (here) this.explore()
    else this.launch(index, free, null, false, landing)
  }
  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen()
      else throw Error('unsupported')
    } catch {
      if (this.modal) {
        const row = $('[data-value="fullscreen"]')?.closest('.row')
        if (row) row.querySelector('strong').textContent = 'Fullscreen unavailable'
      } else this.hud.toast('Fullscreen unavailable', 'screen')
    }
  }
  feedback(type) {
    if (type === 'press') {
      this.inputs.pulse(13, 0.13)
      if (!this.settings.muted) this.audio.burst(0, 0.064, 2286, 353, 0.143, 'bandpass', 0.76, 0, true)
    } else if (type === 'hover' && !this.settings.muted)
      this.audio.burst(0, 0.033, 1793, 951, 0.045, 'bandpass', 0.44, 0, true)
  }
  action(action, value) {
    const sim = this.sim,
      s = this.settings
    if (action === 'reload') {
      location.reload()
      return
    }
    if (!sim) return
    if (sim.crash && !['pause', 'recover', 'close', 'resume', 'sound', 'fullscreen', 'hud'].includes(action))
      return
    if (
      action === 'pause' ||
      action === 'fly' ||
      action === 'sound' ||
      action === 'resume' ||
      action === 'region' ||
      action === 'close' ||
      action === 'free' ||
      action === 'auto' ||
      action === 'continue'
    )
      this.audio.prepare()
    switch (action) {
      case 'fly':
        if (this.state === 'ready') {
          const slot = savedFlight()
          this.launch(slot?.index || 0, false, slot)
        }
        break
      case 'resume':
        this.close(true)
        break
      case 'close':
        this.close()
        break
      case 'pause':
        if (this.modal) this.close()
        else this.open('flight')
        break
      case 'tab':
        this.open(value, false)
        break
      case 'hangar':
      case 'route':
      case 'photo':
        this.open(action)
        break
      case 'choose': {
        const [key, val] = value.split(':')
        this.option(key, val)
        break
      }
      case 'toggle':
        if (['auto', 'fullscreen', 'sound'].includes(value)) this.action(value)
        else this.option(value, !s[value])
        break
      case 'aircraft':
        this.aircraft(value)
        break
      case 'next':
      case 'previous': {
        const i =
          (aircraft.indexOf(sim.plane) + (action === 'next' ? 1 : -1) + aircraft.length) % aircraft.length
        this.aircraft(aircraft[i].id)
        break
      }
      case 'paint':
        this.paint(value)
        break
      case 'camera': {
        const idx = (cameras.indexOf(s.camera) + 1) % cameras.length
        this.option('camera', cameras[idx])
        this.hud.toast(cameraLabels[idx], 'camera', 1.45)
        break
      }
      case 'sound':
        this.option('muted', !s.muted)
        break
      case 'fullscreen':
        this.fullscreen()
        break
      case 'recover':
        if (sim.crash && this.modal) this.close(true)
        if (this.state === 'flying') {
          sim.recover()
          this.inputs.clear()
        }
        break
      case 'level':
        if (this.state === 'flying' && !sim.auto) {
          sim.level()
          this.hud.toast('Levelling wings', 'aircraft', 1.2)
        }
        break
      case 'auto':
        if (sim.onGround) {
          this.hud.toast('Take off before engaging autopilot', 'aircraft')
          break
        }
        sim.setAuto(!sim.auto)
        this.inputs.clear()
        if (this.modal) buildMenu(this, true)
        else if (this.state === 'ready') this.action('fly')
        else this.hud.toast(sim.auto ? 'Autopilot engaged' : 'Manual control', 'autopilot', 1.46)
        break
      case 'hud':
        this.hidden = !this.hidden
        this.sync()
        break
      case 'continue': {
        const slot = savedFlight()
        if (slot) this.launch(slot.index, false, slot)
        break
      }
      case 'free':
        if (sim.free && !sim.landing) this.close(true)
        else this.move(sim.index, true, false, this.underlying === 'flying' && !sim.recovery)
        break
      case 'landing':
        this.audio.prepare()
        this.move(total - 1, true, true)
        break
      case 'region':
        this.move(Number(value))
        break
      case 'confirm':
        if (this.pending.here) this.explore()
        else this.launch(this.pending.index, this.pending.free, null, false, this.pending.landing)
        break
      case 'restart':
        this.move(sim.landing ? total - 1 : 0, sim.free, sim.landing)
        break
      case 'completed':
        sim.setAuto(false)
        this.launch(0, false, null, true)
        break
      case 'explore':
        this.explore()
        break
      case 'download':
        this.photo()
        break
    }
  }
  photo() {
    this.renderer.draw(this.sim, 0, 'paused', false, true)
    const link = document.createElement('a')
    link.download = `Flyby-${this.sim.plane.id}-${Date.now()}.png`
    link.href = by('view').toDataURL('image/png')
    link.click()
  }
  event(event, data) {
    const sim = this.sim
    switch (event) {
      case 'gate':
        if (sim.index < gates.length - 1) this.audio.effect('gate')
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const light = by('pass-light')
          light.classList.toggle('centre', data.centred)
          light.animate([{ opacity: 0.84 }, { opacity: 0 }], { duration: 570, easing: 'ease-out' })
        }
        checkpoint(sim)
        if (regions.some(([i]) => i === sim.index)) this.hud.toast(regionAt(sim.index), 'pin', 3.3)
        else
          this.hud.toast(
            (data.centred ? 'Centre pass' : 'Checkpoint') + ' · ' + pad(sim.index) + ' / 60',
            data.centred ? 'star' : 'flag',
            1.82,
          )
        break
      case 'damage':
        this.audio.scrape(data)
        this.inputs.pulse(data.lost ? 264 : 76, data.lost ? 0.831 : 0.356)
        break
      case 'crash':
        this.inputs.clear()
        this.audio.alarm(true)
        this.inputs.pulse(117, 0.63)
        this.fadeAfter = 0
        show(by('impact'), false)
        show(by('toast'), false)
        write(
          by('rejoin-at'),
          sim.landing
            ? 'Returning to approach'
            : sim.index
              ? 'Returning to gate ' + pad(sim.index)
              : 'Returning to start',
        )
        this.sync()
        break
      case 'impact':
      case 'secondary':
        if (!data.violent && !data.water)
          this.audio.scrape({ kind: 'terrain', side: data.side, level: 0.95, lost: true })
        else
          this.audio.strike(
            data.water,
            event === 'impact' ? data.energy : data.energy * 0.59,
            event === 'impact' ? data.hit.kind : 'terrain',
            data.side,
          )
        this.inputs.pulse(362, 0.93)
        break
      case 'recover':
        this.fadeDuration = sim.recovery
        write(
          by('impact'),
          {
            boundary: 'Beyond the islands',
            rejoin: 'Rejoining the route',
          }[data] || 'Returning to checkpoint',
        )
        show(by('impact'), true)
        this.inputs.clear()
        break
      case 'spawn':
        this.inputs.clear()
        this.audio.reset()
        this.sync()
        this.fadeAfter = 0.37
        show(by('impact'), false)
        this.renderer.rig.reset()
        this.renderer.refresh = true
        this.hud.toast(
          sim.landing
            ? 'Back on approach'
            : sim.index
              ? 'Back at gate ' + pad(sim.index)
              : 'Back at the start',
          'reset',
        )
        break
      case 'landed':
        this.hud.toast(
          (data.water ? 'Water landing' : 'Touchdown') +
            ' · ' +
            (this.settings.imperial
              ? (data.sink * 3.28084).toFixed(1) + ' ft/s'
              : data.sink.toFixed(1) + ' m/s'),
          'check',
          4.1,
        )
        this.audio.effect(data.water ? 'splash' : 'touchdown')
        break
      case 'lift':
        this.hud.toast('Airborne', 'aircraft')
        break
      case 'finish':
        this.audio.effect('finish')
        checkpoint(sim)
        this.result = best(sim)
        this.open('finish')
        break
    }
  }
  draw(dt, t) {
    const sim = this.sim
    this.renderer.draw(sim, dt, this.state, this.modal === 'hangar', this.modal === 'photo')
    if (!by('cockpit').hidden) this.cockpit.draw(sim, this.settings, t, this.renderer.rig)
    if (!this.modal && !this.hidden && !sim.crash)
      this.hud.draw(sim, this.settings, this.renderer.camera, this.state, this.inputs.touch, t)
    if (sim.crash) {
      const { age, time } = sim.crash
      const opacity = clamp((age - 4.672) / 0.327, 0, 1)
      by('fade').style.opacity = opacity
      by('rejoin-bar').style.transform = 'scaleX(' + clamp(sim.recovery / 5, 0, 1) + ')'
      by('crash-title').style.opacity = clamp((time - 0.378) * 3.2, 0, 1)
      by('crash-title').style.transform = 'translateY(' + Math.max(0, 14 - (time - 0.378) * 47) + 'px)'
    } else if (sim.recovery > 0)
      by('fade').style.opacity = clamp(0.19 + (this.fadeDuration - sim.recovery) * 1.99, 0, 0.96)
    else if (this.fadeAfter > 0) {
      this.fadeAfter = Math.max(0, this.fadeAfter - dt)
      by('fade').style.opacity = this.fadeAfter / 0.37
    } else if (by('fade').style.opacity !== '0') by('fade').style.opacity = 0
    this.pausedDraw = false
  }
  loop(t) {
    requestAnimationFrame(this.loop)
    if (document.hidden) return
    const limit =
      this.state === 'paused' || (this.state === 'ready' && !this.settings.showFPS && t > 10000)
        ? 30
        : this.settings.cap
    if (limit && t + 0.88 < this.next) return
    if (limit) {
      const ms = 1000 / limit
      this.next = this.next < t - ms ? t + ms : this.next + ms
    }
    const dt = clamp((t - this.last) / 1000, 0, 0.125)
    this.last = t
    const controls = this.inputs.sample(dt)
    if (this.state === 'flying') {
      this.accumulator += dt
      while (this.accumulator >= step && this.state === 'flying') {
        this.sim.advance(step, controls)
        this.accumulator -= step
      }
    }
    if (this.modal && !this.pausedDraw && !['hangar', 'photo'].includes(this.modal)) return
    this.audio.update(this.sim, this.settings, this.state === 'flying')
    this.draw(dt, t)
    this.frameCount++
    const elapsed = t - this.sampleStart
    if (elapsed >= 1000) {
      this.fps = Math.round((1000 * this.frameCount) / elapsed)
      write(by('fps'), this.fps + ' FPS')
      if (this.settings.showFPS && !this.modal && !this.hidden && !this.sim.crash) show(by('fps'), true)
      if (this.state === 'flying') this.renderer.adapt(this.fps, Math.min(60, this.settings.cap || 60))
      this.frameCount = 0
      this.sampleStart = t
    }
  }
}

function fatal(message) {
  show(by('loader'), true)
  write(by('loading-status'), message)
  show($('#loader button'), true)
}
const game = new Game()
game.boot().catch((e) => {
  console.error(e)
  fatal(
    e.message?.includes('WebGL')
      ? e.message
      : 'Could not prepare the flight. Check your connection, then reload.',
  )
})
if (import.meta.env.DEV) window.flightTest = game
