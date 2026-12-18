import test from 'node:test'
import assert from 'node:assert/strict'
import { Flight } from '../src/flight.js'
import { defaults, loadSettings, checkpoint, best, savedFlight, save } from '../src/profile.js'
import { decodeHeight } from '../src/elevation.js'
const store = new Map()
globalThis.localStorage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) }
test('bad profile values fall back without injecting markup into menus', () => {
  save('options', {
    plane: 'nope',
    colors: { finch: '<script>', kestrel: '#fab123' },
    sensitivity: 500,
    cap: 13,
    weather: 'ice',
  })
  const result = loadSettings()
  assert.equal(result.plane, defaults.plane)
  assert.deepEqual(result.colors, { kestrel: '#fab123' })
  assert.equal(result.sensitivity, 1.8)
  assert.equal(result.cap, 60)
  assert.equal(result.weather, 'clear')
  save('checkpoint', { index: '60' })
  assert.equal(savedFlight(), null)
  store.clear()
})
test('free flight never overwrites a rally save and completion clears it', () => {
  const sim = new Flight()
  sim.reset(24)
  checkpoint(sim)
  assert.equal(savedFlight().index, 24)
  sim.reset(55, true)
  checkpoint(sim)
  assert.equal(savedFlight().index, 24)
  sim.reset(59)
  sim.finished = true
  checkpoint(sim)
  assert.equal(savedFlight(), null)
})
test('clean records keep the fastest result per airframe', () => {
  const sim = new Flight()
  sim.elapsed = 1160
  sim.finished = true
  assert.ok(best(sim).newBest)
  sim.elapsed = 1290
  assert.equal(best(sim).time, 1160)
  sim.bestEligible = false
  sim.elapsed = 190
  assert.equal(best(sim).time, 1160)
})
test('storage-denied browsers can still play', () => {
  globalThis.localStorage = {
    getItem() {
      throw Error()
    },
    setItem() {
      throw Error()
    },
  }
  assert.deepEqual(loadSettings(), defaults)
  assert.ok(!save('test', true))
  assert.equal(savedFlight(), null)
})
test('a damaged elevation file fails explicitly', () => {
  assert.throws(() => decodeHeight(new Uint8Array(8)), /Incomplete elevation/)
})
