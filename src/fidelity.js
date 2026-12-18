export const profiles = {
  low: { pixels: 1070000, mirror: 0, interval: 4, detail: 0.57, shadow: false, forest: 0.45, range: 1650 },
  medium: { pixels: 1830000, mirror: 448, interval: 3, detail: 0.8, shadow: true, forest: 0.68, range: 2450 },
  high: { pixels: 2900000, mirror: 672, interval: 2, detail: 1, shadow: true, forest: 0.86, range: 3200 },
  ultra: { pixels: 5240000, mirror: 960, interval: 1, detail: 1.32, shadow: true, forest: 1, range: 4100 },
}

const auto = [profiles.low, profiles.medium, profiles.high]

// Update once per second. A dip must persist before cutting detail. A short
// resolution trial checks whether pixel throughput is actually the bottleneck.
export class Fidelity {
  constructor() {
    this.reset()
  }
  reset() {
    this.scale = 1
    this.tier = 2
    this.simple = false
    this.slow = this.good = 0
    this.baseline = 0
    this.limit = 0
    this.delay = 20
  }
  profile(settings, width) {
    return profiles[settings.quality] || auto[Math.min(width < 740 ? 1 : 2, this.tier)]
  }
  tune(fps, target, settings, width) {
    if (!settings.adaptive || !fps) return false
    const ratio = fps / target
    if (ratio < 0.87) {
      this.good = 0
      this.slow++
      if (this.slow % 2 !== 0) return false
      if (!this.simple) {
        this.simple = true
        return false
      }
      if (settings.quality === 'auto' && this.tier > 0) {
        this.tier = Math.min(this.tier, width < 740 ? 1 : 2) - 1
        this.scale = 1
        this.limit = 0
        this.baseline = 0
        return true
      }
      if (this.limit && fps >= this.limit * 0.79) return false
      if (this.baseline && fps < this.baseline * 1.065) {
        // No gain after a lower-resolution trial. Retain the last sharp frame size.
        this.scale = this.previous
        this.limit = fps
        this.baseline = 0
        return true
      }
      const floor = this.profile(settings, width) === profiles.low ? 0.76 : 0.61
      const next = Math.max(floor, this.scale - 0.12)
      if (next === this.scale) return false
      this.limit = 0
      this.baseline = fps
      this.previous = this.scale
      this.scale = next
      return true
    }
    this.slow = 0
    this.baseline = 0
    if (ratio < 0.964) {
      this.good = 0
      return false
    }
    this.limit = 0
    this.good++
    if (this.good >= 3 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.04)
      this.good = 0
      return true
    }
    if (this.good >= this.delay && this.tier < 2) {
      this.tier++
      this.good = 0
      this.delay = Math.min(90, this.delay + 15)
      return true
    }
    if (this.good >= 10 && this.tier === 2) this.simple = false
    return false
  }
}
