// Production-only regression run. Fly into the strait with real keys. A
// read-only meter observes the output in a muted, isolated browser profile.
import { launch, open, output, url } from './browser.mjs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'

const browser = await launch()
try {
  const { page, errors, remote } = await open(browser, 1366, 768, {
    plane: 'vector',
    camera: 'cockpit',
    muted: false,
    haptics: true,
  })
  const press = (key) => page.keyboard.press(key)
  const wait = (selector) => page.locator(selector).waitFor({ timeout: 11000 })
  const option = (key) =>
    page.evaluate((key) => JSON.parse(localStorage.getItem('flyby.v1.options'))[key], key)
  const clock = () => page.locator('#clock').innerText()
  const capture = (name) => page.screenshot({ path: resolve(output, name + '.jpg'), quality: 94 })
  await page.evaluate(() => {
    const connect = AudioNode.prototype.connect
    let analyser
    const readout = (window.signal = {
      buzz: 0,
      noise: 0,
      rotating: 0,
      frames: 0,
      peak: 0,
      rumble: 0,
      submissions: 0,
    })
    new MutationObserver(() => {
      readout.submissions++
    }).observe(document.querySelector('#rejoin-bar'), { attributes: true, attributeFilter: ['style'] })
    const frame = new Float32Array(512)
    AudioNode.prototype.connect = function (destination, ...args) {
      if (this instanceof OscillatorNode && this.type === 'sawtooth') readout.buzz++
      if (this instanceof AudioBufferSourceNode) readout.noise++
      if (destination === this.context.destination) {
        analyser = this.context.createAnalyser()
        analyser.fftSize = 512
        connect.call(this, analyser)
      }
      return connect.call(this, destination, ...args)
    }
    const pad = {
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0 })),
      vibrationActuator: {
        playEffect: async (type, settings) => {
          if (type === 'dual-rumble' && settings.strongMagnitude > 0.6) readout.rumble++
        },
      },
    }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
    function meter() {
      if (document.body.dataset.crash === 'true' && document.body.dataset.state === 'flying' && analyser) {
        analyser.getFloatTimeDomainData(frame)
        for (const v of frame) readout.peak = Math.max(readout.peak, Math.abs(v))
        readout.frames++
        const title = document.querySelector('#crash-title')
        if (Number(title.style.opacity) > 0.01) readout.rotating++
      }
      requestAnimationFrame(meter)
    }
    meter()
  })
  await press('Space')
  await wait('body[data-state=flying] #cockpit:visible')
  await press('Tab')
  await wait('#overlay[data-type=flight]:visible')
  const pausedTime = await clock()
  await press('Tab')
  await wait('body[data-state=flying]')
  await press('Escape')
  const toggle = (name) => page.getByRole('switch', { name, exact: true }).click()
  await toggle('Scenic cruise')
  assert.equal(await option('scenic'), true)
  await toggle('Scenic cruise')
  assert.equal(await option('scenic'), false)
  await page.getByRole('button', { name: 'Controls', exact: true }).click()
  await toggle('Haptic feedback')
  assert.equal(await option('haptics'), false)
  await toggle('Haptic feedback')
  assert.equal(await option('haptics'), true)
  await press('Escape')
  assert.ok((await clock()) >= pausedTime)
  const dive = async () => {
    await page.keyboard.down('s')
    try {
      await wait('body[data-crash=true] #replay:visible')
      assert.equal(await page.locator('#cockpit').isVisible(), false)
      assert.equal(await page.locator('#hud').isVisible(), false)
      assert.equal(await page.locator('#impact').isVisible(), false)
    } finally {
      await page.keyboard.up('s')
    }
  }
  await dive()
  const first = Date.now()
  await page.waitForFunction(() => Number(document.querySelector('#crash-title').style.opacity) > 0.51)
  await capture('impact-water')
  await wait('body[data-crash=false] #cockpit:visible')
  const ms = Date.now() - first
  assert.ok(ms >= 4560 && ms <= 5880, 'Recovery in ' + ms + ' ms')
  assert.equal(await page.locator('#next').innerText(), '01')
  const signal = await page.evaluate(() => window.signal)
  assert.ok(signal.buzz >= 1 && signal.noise > 8 && signal.rumble >= 2)
  assert.ok(signal.peak > 0.001 && signal.peak < 1, JSON.stringify(signal))
  assert.ok(signal.rotating > 20)
  console.log('Splash and return in ' + ms + ' ms', signal)
  await press('c')
  await dive()
  await press('Escape')
  await wait('#overlay[data-type=intermission]:visible')
  const bar = page.locator('#rejoin-bar')
  const frozen = await bar.getAttribute('style')
  await capture('replay-paused')
  assert.equal(await bar.getAttribute('style'), frozen)
  await press('r')
  await wait('body[data-state=flying][data-crash=false] #hud:visible')
  assert.equal(await page.locator('#next').innerText(), '01')
  await dive()
  await page.locator('#replay button').click()
  await wait('body[data-state=flying][data-crash=false] #hud:visible')
  await press('b')
  await wait('#overlay[data-type=hangar]:visible')
  await page.locator('[data-action=aircraft][data-value=finch]').click()
  await press('Escape')
  await wait('body[data-state=flying]')
  assert.deepEqual(errors, [])
  assert.equal(await page.evaluate(() => document.querySelector('#view').getContext('webgl2').getError()), 0)
  if (url.startsWith('file:')) assert.deepEqual(remote, [])
  console.log(
    'Passed Tab, Scenic, alarms, controller feedback, automatic recovery, pause, R and clickable rejoin',
  )
} finally {
  await browser.close()
}
