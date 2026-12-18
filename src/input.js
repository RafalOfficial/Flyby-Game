import { clamp, damp, wrap } from './flight.js'
import { by, show } from './ui.js'

const keyboard = {
  KeyP: 'pause',
  Escape: 'pause',
  KeyC: 'camera',
  KeyV: 'auto',
  KeyM: 'sound',
  KeyF: 'fullscreen',
  KeyR: 'recover',
  KeyH: 'hud',
  KeyG: 'route',
  KeyB: 'hangar',
  KeyO: 'photo',
  KeyL: 'level',
}
const flyingKeys = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'Equal',
  'Minus',
  'NumpadAdd',
  'NumpadSubtract',
])
const dead = (value) => Math.sign(value) * clamp((Math.abs(value) - 0.09) / 0.91, 0, 1)

export class Controls {
  constructor(game) {
    const keys = (this.keys = new Set())
    this.stick = { bank: 0, pitch: 0 }
    this.mouse = { bank: 0, pitch: 0 }
    this.game = game
    this.touchUsed = matchMedia('(pointer:coarse)').matches
    this.padButtons = []
    this.drag = null
    const canvas = by('view')
    const body = document.body
    const keydown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
      const code = e.code
      if (game.state === 'loading') return
      if (code === 'Tab' && !e.shiftKey && !game.modal && (game.state === 'flying' || e.target === body)) {
        e.preventDefault()
        if (!e.repeat) {
          this.tabPause = true
          game.action('pause')
        }
        return
      }
      if (
        code === 'Tab' &&
        game.modal &&
        this.tabPause &&
        !e.shiftKey &&
        e.target.matches?.('[data-action="close"]')
      ) {
        e.preventDefault()
        if (!e.repeat) {
          this.tabPause = false
          game.action('resume')
        }
        return
      }
      if (code !== 'Tab' || e.shiftKey) this.tabPause = false
      if (game.sim?.crash && code === 'KeyR') {
        e.preventDefault()
        if (!e.repeat) game.action('recover')
        return
      }
      if (
        e.target instanceof Element &&
        e.target.matches('button,select,input') &&
        code !== 'Escape' &&
        code !== 'KeyP' &&
        game.state !== 'flying'
      ) {
        if (!e.target.matches('button') || code === 'Enter' || code === 'Space') return
      }
      if (game.modal) {
        if (code === 'Escape' || code === 'KeyP') {
          e.preventDefault()
          if (!e.repeat) game.action('close')
        } else if (game.modal === 'hangar' && ['ArrowLeft', 'ArrowRight'].includes(code)) {
          e.preventDefault()
          if (!e.repeat) game.action(code === 'ArrowLeft' ? 'previous' : 'next')
        } else if (game.modal === 'photo' && code === 'Enter') {
          e.preventDefault()
          game.action('download')
        }
        return
      }
      if (code in keyboard) {
        e.preventDefault()
        if (!e.repeat) game.action(keyboard[code])
        return
      }
      if (game.state === 'ready' && (code === 'Enter' || flyingKeys.has(code))) {
        e.preventDefault()
        if (e.repeat) return
        game.action('fly')
        if (code === 'Enter' || code === 'Space') return
      }
      if (game.state !== 'flying' || !flyingKeys.has(code)) return
      e.preventDefault()
      if (!e.repeat) {
        this.takeOver()
        keys.add(code)
      }
    }
    addEventListener('keydown', keydown)
    addEventListener('keyup', (e) => keys.delete(e.code))
    addEventListener('blur', () => game.onBlur())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) game.onBlur()
    })
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') this.touchUsed = true
      this.tabPause = false
    })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    canvas.addEventListener('pointerdown', (e) => {
      if (game.modal || game.state === 'loading' || game.sim?.crash) return
      if (e.button === 2 || game.settings.input !== 'mouse' || e.pointerType === 'touch') {
        this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId }
        canvas.setPointerCapture(e.pointerId)
      }
    })
    canvas.addEventListener('pointermove', (e) => {
      if (game.modal || game.state === 'loading' || game.sim?.crash) return
      const rig = game.renderer.rig
      if (this.drag && e.pointerId === this.drag.id) {
        rig.lookX += clamp((e.clientX - this.drag.x) * 0.007, -0.45, 0.45)
        rig.lookY = clamp(rig.lookY + (e.clientY - this.drag.y) * 0.005, -0.55, 1.03)
        this.drag.x = e.clientX
        this.drag.y = e.clientY
      } else if (
        game.state === 'flying' &&
        game.settings.input === 'mouse' &&
        e.pointerType === 'mouse' &&
        !game.sim.auto
      ) {
        this.mouse.bank = dead((e.clientX - innerWidth * 0.5) / (innerWidth * 0.316))
        this.mouse.pitch = dead((innerHeight * 0.5 - e.clientY) / (innerHeight * 0.358))
      }
    })
    canvas.addEventListener('lostpointercapture', () => {
      this.drag = null
    })
    canvas.addEventListener('pointerleave', () => {
      this.mouse.pitch = this.mouse.bank = 0
    })
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!game.modal && game.state !== 'loading')
          game.renderer.rig.zoom = clamp(game.renderer.rig.zoom + e.deltaY * 0.00074, 0.81, 1.69)
      },
      { passive: true },
    )
    const stick = by('stick')
    let pointer
    const stickMove = (e) => {
      if (pointer !== e.pointerId) return
      const box = stick.getBoundingClientRect()
      const x = e.clientX - box.x - box.width * 0.5,
        y = e.clientY - box.y - box.height * 0.5
      const radius = box.width * 0.34
      const factor = Math.max(radius, Math.hypot(x, y))
      this.stick.bank = x / factor
      this.stick.pitch = -y / factor
      stick.firstElementChild.style.transform = `translate(${(x * radius) / factor}px,${(y * radius) / factor}px)`
    }
    stick.addEventListener('pointerdown', (e) => {
      if (pointer !== undefined) return
      pointer = e.pointerId
      stick.setPointerCapture(pointer)
      this.takeOver()
      stickMove(e)
    })
    stick.addEventListener('pointermove', stickMove)
    stick.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId !== pointer) return
      pointer = undefined
      this.stick.bank = this.stick.pitch = 0
      stick.firstElementChild.style.transform = ''
    })
    for (const button of document.querySelectorAll('[data-key]')) {
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        this.takeOver()
        keys.add(button.dataset.key)
      })
      button.addEventListener('lostpointercapture', () => keys.delete(button.dataset.key))
    }
    let rotate
    const backdrop = by('backdrop')
    backdrop.addEventListener('pointerdown', (e) => {
      if (!['hangar', 'photo'].includes(game.modal)) return
      rotate = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }
      backdrop.setPointerCapture(e.pointerId)
    })
    backdrop.addEventListener('pointermove', (e) => {
      if (!rotate || e.pointerId !== rotate.id) return
      const rig = game.renderer.rig
      const dx = e.clientX - rotate.x,
        dy = e.clientY - rotate.y
      if (Math.abs(dx) + Math.abs(dy) > 1) rotate.moved = true
      if (game.modal === 'hangar') rig.hangarAngle += dx * 0.009
      if (game.modal === 'photo') {
        rig.lookX += dx * 0.008
        rig.lookY = clamp(rig.lookY + dy * 0.004, -0.55, 1.09)
      }
      rotate.x = e.clientX
      rotate.y = e.clientY
    })
    backdrop.addEventListener('pointerup', () => {
      rotate = null
    })
    backdrop.addEventListener(
      'wheel',
      (e) => {
        if (game.modal === 'photo' || game.modal === 'hangar') {
          const rig = game.renderer.rig
          rig.zoom = clamp(rig.zoom + e.deltaY * 0.00069, 0.74, 2.25)
        }
      },
      { passive: true },
    )
    body.addEventListener('click', (e) => {
      const button = e.target.closest('button[data-action]')
      if (button) {
        if (e.detail) button.blur()
        game.feedback('press')
        game.action(button.dataset.action, button.dataset.value)
      } else if (e.target === backdrop && game.modal !== 'hangar' && game.modal !== 'photo')
        game.action('close')
    })
    body.addEventListener('pointerover', (e) => {
      if (!game.modal || e.pointerType !== 'mouse') return
      const el = e.target.closest('button:not(:disabled), select')
      if (!el || el.contains(e.relatedTarget) || performance.now() - (this.hovered || 0) < 82) return
      this.hovered = performance.now()
      game.feedback('hover')
    })
  }
  pulse(duration, strength) {
    if (!this.game.settings.haptics) return
    try {
      const motor = this.pad?.vibrationActuator
      if (motor?.playEffect)
        motor
          .playEffect('dual-rumble', {
            duration,
            startDelay: 0,
            weakMagnitude: strength * 0.78,
            strongMagnitude: strength,
          })
          ?.catch(() => {})
      else if (this.touchUsed) navigator.vibrate?.(duration)
    } catch {
      /* Embeds and browser privacy settings can block haptics. */
    }
  }
  get touch() {
    const mode = this.game.settings.touch
    return mode === 'on' || (mode === 'auto' && this.touchUsed)
  }
  takeOver() {
    if (this.game.sim.auto) this.game.action('auto')
  }
  clear() {
    this.keys.clear()
    this.mouse.pitch = this.mouse.bank = this.stick.pitch = this.stick.bank = 0
    this.drag = null
  }
  sample(dt) {
    const { settings, renderer, state, modal } = this.game
    const down = (...choices) => Number(choices.some((k) => this.keys.has(k)))
    let pad
    // Sandboxed embeds can withhold access to the Gamepad API.
    if (!this.noPad) {
      try {
        const pads = navigator.getGamepads?.()
        if (pads)
          for (const candidate of pads)
            if (candidate?.connected) {
              pad = candidate
              break
            }
      } catch {
        this.noPad = true
      }
    }
    const axis = (k) => (pad ? dead(pad.axes[k] || 0) : 0)
    this.pad = pad
    const button = (k) => pad?.buttons[k]?.value || 0
    if (pad) {
      for (const [key, action] of [
        [0, 'fly'],
        [3, 'camera'],
        [1, 'recover'],
        [9, 'pause'],
        [2, 'auto'],
      ]) {
        const pressed = button(key) > 0.5
        if (pressed && !this.padButtons[key]) {
          if (modal && (key === 9 || key === 1)) this.game.action('close')
          else if (!modal && (key !== 0 || state === 'ready')) this.game.action(action)
        }
        this.padButtons[key] = pressed
      }
      if (
        !modal &&
        (Math.abs(axis(0)) + Math.abs(axis(1)) > 0.26 ||
          Math.max(button(4), button(5), button(6), button(7)) > 0.24)
      )
        this.takeOver()
    } else if (this.padButtons.length) this.padButtons.length = 0
    const mouse = settings.input === 'mouse' && state === 'flying' && !this.touch && !this.game.sim.auto
    show(by('yoke'), mouse && !this.drag)
    if (mouse)
      by('yoke').firstElementChild.style.transform =
        `translate(${this.mouse.bank * 65}px,${-this.mouse.pitch * 65}px)`
    if (!this.drag && !modal) {
      const rig = renderer.rig
      rig.lookX = damp(wrap(rig.lookX), axis(2) * 2.65, 8, dt)
      rig.lookY = damp(rig.lookY, axis(3) * 0.65, 8, dt)
    }
    const steer = (a) => clamp(a * settings.sensitivity, -1, 1)
    return {
      pitch:
        steer(
          down('KeyW', 'ArrowUp') -
            down('KeyS', 'ArrowDown') +
            this.stick.pitch +
            (mouse ? this.mouse.pitch : 0) -
            axis(1),
        ) * (settings.invert ? -1 : 1),
      bank: steer(
        down('KeyD', 'ArrowRight') -
          down('KeyA', 'ArrowLeft') +
          this.stick.bank +
          (mouse ? this.mouse.bank : 0) +
          axis(0),
      ),
      yaw: steer(down('KeyE') - down('KeyQ') + button(5) - button(4)),
      thrust: clamp(
        down('ShiftLeft', 'ShiftRight', 'Equal', 'NumpadAdd') -
          down('Space', 'Minus', 'NumpadSubtract') +
          button(7) -
          button(6),
        -1,
        1,
      ),
    }
  }
}
