import { clamp } from './flight.js'

// Entirely local mechanical effects. Each buffer is a pressure or turbulence signal.
function noise(context, seconds) {
  const b = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate)
  const data = b.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return b
}
function ignition(context) {
  const b = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
  const data = b.getChannelData(0)
  // 72 exhaust pulses with uneven firing strength and timing, two seconds at nominal RPM.
  for (let i = 0; i < 72; i++) {
    const start = Math.floor(((i + Math.random() * 0.086) * data.length) / 72)
    const strength = (i % 2 ? 0.54 : 1) * (0.78 + Math.random() * 0.22)
    for (let j = 0; j < context.sampleRate * 0.048; j++) {
      const t = j / context.sampleRate
      const impulse = Math.sin(t * 562) * Math.exp(-t * 142) + 0.4 * Math.sin(t * 1101) * Math.exp(-t * 198)
      data[(start + j) % data.length] +=
        strength * (impulse + 0.153 * (Math.random() - 0.5) * Math.exp(-t * 41))
    }
  }
  return b
}
function route(ctx, output, buffer, kind, hz, q = 0.55) {
  const source = ctx.createBufferSource(),
    gain = ctx.createGain(),
    filter = ctx.createBiquadFilter()
  source.buffer = buffer
  source.loop = true
  filter.type = kind
  filter.frequency.value = hz
  filter.Q.value = q
  gain.gain.value = 0
  source.connect(filter).connect(gain).connect(output)
  source.start()
  return { source, filter, gain: gain.gain }
}
export class Ambience {
  prepare() {
    try {
      if (!this.ctx) {
        const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
        const mix = (this.mix = ctx.createGain())
        this.master = ctx.createGain()
        mix.gain.value = 0
        this.master.gain.value = 0
        mix.connect(this.master).connect(ctx.destination)
        const fx = (this.fx = ctx.createGain())
        this.active = new Set()
        fx.connect(this.master)
        this.nextAlert = 0
        this.nextCrackle = 0
        this.wind = route(ctx, mix, noise(ctx, 3.8), 'bandpass', 618, 0.53)
        this.exhaust = route(ctx, mix, ignition(ctx), 'lowpass', 700)
        this.prop = route(ctx, mix, ignition(ctx), 'bandpass', 188, 1.33)
        this.jet = route(ctx, mix, noise(ctx, 2.77), 'bandpass', 680, 1.7)
        this.air = route(ctx, mix, noise(ctx, 3.16), 'lowpass', 352)
        this.transient = noise(ctx, 2.6)
        this.roar = route(ctx, fx, this.transient, 'lowpass', 410, 0.42)
        this.grind = route(ctx, fx, noise(ctx, 2.4), 'bandpass', 762, 0.786)
        this.buffet = route(ctx, mix, this.transient, 'bandpass', 118, 0.91)
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
    } catch {
      this.ctx = null
    }
  }
  // Filtered pressure impulses. Impact layers have independent envelopes
  // so the structural crack leads the deeper pressure wave and debris.
  burst(delay, seconds, from, to, amount, type = 'bandpass', q = 0.63, side = 0, ui = false) {
    if (!this.ctx || !this.transient) return
    const ctx = this.ctx,
      start = ctx.currentTime + delay
    const src = ctx.createBufferSource(),
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter()
    src.buffer = this.transient
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(from, start)
    filter.frequency.exponentialRampToValueAtTime(to, start + seconds * 0.91)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.linearRampToValueAtTime(amount, start + Math.min(0.011, seconds * 0.071))
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    const chain = src.connect(filter).connect(gain)
    const pan = side && ctx.createStereoPanner?.()
    if (pan) {
      pan.pan.value = side * 0.57
      chain.connect(pan)
    }
    ;(pan || chain).connect(ui ? this.master : this.fx)
    if (!ui) this.active.add(src)
    src.start(start, Math.random() * 0.43)
    src.stop(start + seconds + 0.01)
    src.onended = () => {
      this.active.delete(src)
      src.disconnect()
      filter.disconnect()
      gain.disconnect()
      if (pan) pan.disconnect()
    }
  }
  alarm(urgent = false) {
    if (!this.ctx || !this.transient) return
    const t = this.ctx.currentTime
    if (t < this.nextAlert) return
    this.nextAlert = t + (urgent ? 0.429 : 0.94)
    // A rough, fixed-frequency warning buzzer, gated by the fault.
    const buzzer = this.ctx.createOscillator(),
      gain = this.ctx.createGain(),
      filter = this.ctx.createBiquadFilter()
    buzzer.type = 'sawtooth'
    buzzer.frequency.value = urgent ? 871 : 713
    filter.type = 'lowpass'
    filter.frequency.value = 1750
    const length = urgent ? 0.206 : 0.136
    gain.gain.setValueAtTime(0.0001, t)
    for (let i = 0; i < 2; i++) {
      const start = t + i * length
      gain.gain.linearRampToValueAtTime(0.114, start + 0.006)
      gain.gain.setValueAtTime(0.096, start + length * 0.46)
      gain.gain.linearRampToValueAtTime(0.0001, start + length * 0.54)
    }
    buzzer.connect(filter).connect(gain).connect(this.fx)
    this.active.add(buzzer)
    buzzer.start(t)
    buzzer.stop(t + 2 * length)
    buzzer.onended = () => {
      this.active.delete(buzzer)
      buzzer.disconnect()
      filter.disconnect()
      gain.disconnect()
    }
  }
  reset() {
    if (!this.active) return
    const now = this.ctx.currentTime
    for (const source of this.active) source.stop(now + 0.012)
    this.active.clear()
    this.roar.gain.setTargetAtTime(0, now, 0.019)
    this.grind.gain.setTargetAtTime(0, now, 0.019)
    this.ignited = null
    this.nextAlert = 0
  }
  strike(water, energy = 1, obstacle = 'terrain', side = 0) {
    if (!this.ctx || !this.transient) return
    const k = clamp(0.65 + 0.57 * energy, 0.74, 1.3)
    this.burst(0, 0.387, 3305, 275, 0.54 * k, 'bandpass', 0.43)
    this.burst(0.013, 0.936, 343, 64, 1.38 * k, 'lowpass', 1.315)
    this.burst(0.073, 1.614, 126, 37, (water ? 2.1 : 1.04) * k, 'lowpass', 1.16)
    if (water) {
      this.burst(0.12, 1.79, 1888, 253, 0.754 * k, 'bandpass', 0.28)
      this.burst(0.573, 1.876, 721, 1734, 0.276 * k, 'highpass', 0.23)
    } else {
      this.burst(0.014, 0.751, 1481, 68, 0.79 * k, 'lowpass', 0.963)
      const timber = obstacle === 'tree' || obstacle === 'leaves'
      this.burst(0.013, 0.146, timber ? 862 : 3781, timber ? 256 : 719, 0.418 * k, 'bandpass', 1.731, side)
      this.burst(0.076, 0.326, timber ? 1257 : 2537, 236, 0.294 * k, 'bandpass', timber ? 1.1 : 4.7, -side)
      for (let i = 0; i < 14; i++)
        this.burst(
          0.054 + Math.random() * 0.875,
          0.12 + Math.random() * 0.47,
          412 + Math.random() * 2452,
          92,
          0.063 + Math.random() * 0.144,
          'bandpass',
          2.52,
          Math.random() * 2 - 1,
        )
    }
  }
  scrape(event) {
    const { side, level, lost, kind } = event
    const liquid = kind === 'water' || kind === 'leaves'
    this.burst(
      0,
      0.436,
      liquid ? 2675 : 1736,
      311,
      0.316 + level * 0.38,
      'bandpass',
      liquid ? 0.382 : 1.425,
      side,
    )
    if (!liquid) this.burst(0.038, 0.443, 3162, 671, 0.165, 'bandpass', 3.3, side)
    if (lost) this.burst(0.018, 1.04, 483, 87, 1.22, 'lowpass', 1.334, side)
    this.alarm(lost)
  }
  effect(kind) {
    if (!this.ctx || !this.transient) return
    const ctx = this.ctx
    const now = ctx.currentTime
    const src = ctx.createBufferSource(),
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter()
    src.buffer = this.transient
    src.connect(filter).connect(gain).connect(this.fx)
    const crash = kind === 'impact',
      gate = kind === 'gate' || kind === 'finish'
    const water = kind === 'splash'
    const len = crash ? 0.96 : kind === 'finish' ? 1.18 : gate ? 0.49 : water ? 0.67 : 0.106
    filter.type = crash ? 'lowpass' : 'bandpass'
    filter.Q.value = gate ? 0.838 : water ? 0.36 : 1.55
    filter.frequency.setValueAtTime(crash ? 1700 : gate ? 213 : 1200, now)
    filter.frequency.exponentialRampToValueAtTime(crash ? 75 : gate ? 2753 : 471, now + len * 0.34)
    filter.frequency.exponentialRampToValueAtTime(crash ? 49 : gate ? 201 : 208, now + len)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(crash ? 0.89 : gate ? 0.344 : 0.13, now + (gate ? 0.16 : 0.005))
    gain.gain.exponentialRampToValueAtTime(0.0001, now + len)
    src.start(now)
    src.stop(now + len)
    src.onended = () => {
      src.disconnect()
      filter.disconnect()
      gain.disconnect()
    }
  }
  silence() {
    if (this.mix) {
      this.mix.gain.setTargetAtTime(0, this.ctx.currentTime, 0.041)
      this.fx.gain.setTargetAtTime(0, this.ctx.currentTime, 0.031)
    }
  }
  update(sim, s, live) {
    if (!this.ctx || !this.wind) return
    const t = this.ctx.currentTime
    const set = (p, v, r = 0.143) => p.setTargetAtTime(v, t, r)
    set(this.master.gain, s.muted ? 0 : s.volume * 0.71, 0.03)
    set(this.mix.gain, live && !sim.recovery ? 1 : live && sim.crash && !sim.crash.struck ? 0.486 : 0, 0.058)
    set(this.fx.gain, live ? 1 : 0, 0.018)
    if (!live || s.muted) return
    const c = sim.crash,
      damage = sim.damage
    if (c?.struck) {
      const burning = !c.water && c.time >= c.response.ignite
      if (burning && this.ignited !== c) {
        this.ignited = c
        if (c.time - c.response.ignite < 0.22) {
          const power = Math.min(1.19, c.energy)
          this.burst(0, 1.917, 218, 49, 1.943 * power, 'lowpass', 1.427)
          this.burst(0.009, 1.378, 119, 38, 2.126 * power, 'lowpass', 1.038)
          this.burst(0.023, 0.634, 1138, 121, 0.663 * power, 'lowpass', 0.763)
        }
      }
      const slide = c.plume.at(-1)?.contact && !c.water ? Math.min(1, sim.speed / 29) : 0
      set(this.grind.gain, slide * (0.252 + 0.067 * Math.sin(32 * c.time)), 0.027)
      set(this.grind.filter.frequency, 327 + slide * 1377, 0.054)
      set(this.roar.filter.frequency, c.water ? 822 : 372, 0.05)
      set(this.roar.gain, (c.water ? 0.47 : burning ? 0.79 : 0) * clamp((5 - c.age) * 0.713, 0, 1), 0.124)
      if (burning && t > this.nextCrackle) {
        this.burst(0.01, 0.097 + Math.random() * 0.116, 1435, 277, 0.08 + Math.random() * 0.078, 'bandpass')
        this.nextCrackle = t + 0.071 + Math.random() * 0.18
      }
      return
    }
    set(this.roar.gain, 0, 0.03)
    set(this.grind.gain, 0, 0.03)
    if (c || sim.danger || sim.stall > 0.24) this.alarm(true)
    else if (damage.worst > 0.54 && damage.last && sim.elapsed - damage.last.elapsed < 4) this.alarm()
    set(this.buffet.gain, damage.worst * (0.439 + Math.sin(sim.elapsed * 24.3) * 0.131))
    const { id, max } = sim.plane
    const jet = id === 'vector'
    const rpm = (0.716 + sim.throttle * 0.89 + (sim.speed / max) * 0.151) * (c ? 0.65 : 1)
    const throttle = 0.27 + 0.73 * sim.throttle
    const ratio = clamp(sim.speed / max, 0, 1.09)
    const inside = s.camera === 'cockpit'
    const open = inside ? 0.56 : 1
    set(this.exhaust.source.playbackRate, rpm * (id === 'finch' ? 1.26 : id === 'moth' ? 0.787 : 1), 0.31)
    set(this.exhaust.gain, jet ? 0 : (0.19 + throttle * 0.23) * (inside ? 0.86 : 1))
    set(this.exhaust.filter.frequency, open * (294 + 562 * throttle))
    set(this.prop.source.playbackRate, rpm * (id === 'marlin' ? 2.081 : 1.48), 0.243)
    set(this.prop.gain, jet ? 0 : throttle * open * 0.173)
    set(this.prop.filter.frequency, rpm * 137)
    const moving = clamp(sim.speed / 10, 0, 1)
    set(this.wind.gain, open * (0.096 + ratio * 0.244 + Math.abs(sim.slip) * 0.073) * moving)
    set(this.wind.filter.frequency, open * (280 + ratio * 1277))
    set(this.jet.gain, jet ? 0.31 * open * throttle : 0)
    set(this.jet.filter.frequency, 521 + throttle * 2046, 0.4)
    if (sim.onGround) {
      const floater = id === 'marlin'
      set(this.air.gain, 0.83 * moving * (0.42 + 0.58 * ratio))
      set(this.air.filter.frequency, floater ? 912 : 108 + 68 * ratio)
    } else {
      set(this.air.gain, jet ? 0.869 * throttle : 0.099 * ratio)
      set(this.air.filter.frequency, jet ? 386 : 197)
    }
  }
}
