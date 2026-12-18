import test from 'node:test'
import assert from 'node:assert/strict'
import { Fidelity, profiles } from '../src/fidelity.js'

const settings = { adaptive: true, quality: 'auto' }
function sample(f, frames, options = settings, target = 60) {
  for (const fps of frames) f.tune(fps, target, options, 1366)
}
test('isolated slow frames and matching a low cap keep detail stable', () => {
  const f = new Fidelity()
  sample(f, [59, 37, 60, 55, 45, 58])
  sample(f, [30, 29, 30, 30, 30], settings, 30)
  assert.equal(f.profile(settings, 1366), profiles.high)
  assert.equal(f.profile(settings, 390), profiles.medium)
  assert.equal(f.scale, 1)
  assert.equal(f.simple, false)
})
test('overload sheds overlay expense before reducing draw detail and resolution', () => {
  const f = new Fidelity()
  sample(f, [40, 36])
  assert.equal(f.simple, true)
  assert.equal(f.scale, 1)
  sample(f, [38, 39])
  assert.equal(f.profile(settings, 1366), profiles.medium)
  sample(f, [37, 44, 40, 43])
  assert.equal(f.profile(settings, 1366), profiles.low)
  assert.ok(f.scale < 1)
  sample(f, [44, 42, 42, 42, 41, 43, 41, 43])
  assert.equal(f.scale, 1, 'restore clarity when a smaller back buffer made no difference')
  sample(f, Array(75).fill(60))
  assert.equal(f.profile(settings, 1366), profiles.high)
  assert.equal(f.simple, false)
})
test('explicit quality stays selected and fixed resolution disables adaptive updates', () => {
  const f = new Fidelity()
  const pinned = { quality: 'ultra', adaptive: true }
  sample(f, [25, 28, 30, 30, 37, 37], pinned)
  assert.equal(f.profile(pinned, 1366), profiles.ultra)
  assert.ok(f.scale < 1)
  f.reset()
  sample(f, Array(40).fill(23), { ...pinned, adaptive: false })
  assert.equal(f.scale, 1)
  assert.equal(f.simple, false)
})
