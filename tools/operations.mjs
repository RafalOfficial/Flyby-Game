// Exercise production UI entry points in a fresh temporary profile.
// No acceleration of physics or debug hooks. The return flight starts from a stored checkpoint.
import { launch, open, output, url } from './browser.mjs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'

const browser = await launch()
try {
  const { page, errors, remote } = await open(browser, 1366, 768, { plane: 'vector', cap: 30, showFPS: true })
  const press = (key) => page.keyboard.press(key)
  const click = (name) => page.locator(`button[data-action="${name}"]:visible`).first().click()
  const wait = (id, value, timeout = 5900) =>
    page.waitForFunction(([id, value]) => document.getElementById(id).textContent === value, [id, value], {
      timeout,
    })
  const snap = (name) => page.screenshot({ path: resolve(output, name + '.png'), animations: 'disabled' })
  const read = (id) => page.locator('#' + id).textContent()
  const waitUntil = (fn, timeout = 6000) => page.waitForFunction(fn, null, { timeout })
  const hold = async (key, criterion) => {
    await page.keyboard.down(key)
    try {
      await waitUntil(criterion, 4200)
    } finally {
      await page.keyboard.up(key)
    }
  }
  page.setDefaultTimeout(7500)
  await press('f')
  await waitUntil(() => !!document.fullscreenElement)
  await press('f')
  await waitUntil(() => !document.fullscreenElement)
  // Monitor the game's final sound bus inside the isolated, muted browser.
  await page.evaluate(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination === this.context.destination) {
        const analyser = this.context.createAnalyser()
        connect.call(this, analyser)
        const data = new Float32Array(analyser.fftSize)
        window.level = () => {
          analyser.getFloatTimeDomainData(data)
          return Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length)
        }
      }
      return connect.call(this, destination, ...args)
    }
  })
  await press('m')
  await press('Space')
  await waitUntil(() => window.level?.() > 0.001)
  await press('m')
  await waitUntil(() => window.level() < 0.0001)
  await waitUntil(() => /^2[7-9]|^3[0-1]/.test(document.querySelector('#fps').textContent))
  const fps = await read('fps')
  await hold('w', () => Number(document.querySelector('#altitude').textContent) > 170)
  await hold('s', () => Number(document.querySelector('#altitude').textContent) < 168)
  await hold('q', () => parseInt(document.querySelector('#heading-value').textContent) > 350)
  await hold('e', () => parseInt(document.querySelector('#heading-value').textContent) < 6)
  await hold('a', () => parseInt(document.querySelector('#heading-value').textContent) > 340)
  await hold('d', () => parseInt(document.querySelector('#heading-value').textContent) < 8)
  await hold('Shift', () => parseInt(document.querySelector('#power').textContent) > 40)
  await hold('Space', () => parseInt(document.querySelector('#power').textContent) < 27)
  assert.deepEqual(errors, [])
  console.log('Passed F, mute/sound, cap (' + fps + '), pitch, roll, yaw and throttle')
  // Negative heading wraps to 359°. Verify a connected standard gamepad can take over.
  await press('v')
  await page.locator('#auto-indicator:visible').waitFor()
  await page.evaluate(() => {
    window.pad = {
      connected: true,
      mapping: 'standard',
      axes: [0.64, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.pad] })
  })
  await page.locator('#auto-indicator').waitFor({ state: 'hidden' })
  await page.evaluate(() => {
    window.pad.axes[0] = 0
    window.pad.buttons[3].value = 1
  })
  await page.locator('body[data-camera=wide]').waitFor()
  await page.evaluate(() => {
    delete navigator.getGamepads
  })
  await press('c')
  await press('g')
  await click('landing')
  await click('confirm')
  await wait('goal', 'Approach')
  await wait('next', 'RWY 36')
  await press('v')
  await page.locator('#auto-indicator:visible').waitFor()
  await waitUntil(() => parseInt(document.querySelector('#altitude').textContent) < 39, 20000)
  await snap('glide')
  await wait('goal', 'Landed', 26000)
  await wait('airspeed', '0', 12500)
  await press('c')
  await snap('touchdown')
  for (const [id, lane] of [
    ['marlin', 'Water'],
    ['vector', 'RWY 36'],
  ]) {
    await press('b')
    await page.locator('button[data-action="aircraft"][data-value="' + id + '"]:visible').click()
    await press('Escape')
    await wait('next', lane)
    await wait('goal', 'Landed')
    assert.equal(await read('airspeed'), '0')
    if (id === 'marlin') await snap('moored')
  }
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  try {
    await wait('goal', 'Free flight', 9500)
    await waitUntil(() => parseInt(document.querySelector('#altitude').textContent) > 19)
  } finally {
    await page.keyboard.up('w')
    await page.keyboard.up('Shift')
  }
  assert.deepEqual(errors, [])
  console.log('Passed simulated controller, runway selection, touchdown, stop, lane transfer and takeoff')
  await page.evaluate(() => {
    localStorage.setItem(
      'flyby.v1.checkpoint',
      JSON.stringify({
        index: 59,
        startIndex: 0,
        elapsed: 591,
        centres: 56,
        travel: 31903,
        retries: 0,
        assisted: true,
        plane: 'vector',
      }),
    )
  })
  // Reload rebuilds the terrain and WebGL programs. Wait for the same
  // startup signal as the initial open before inspecting the restored HUD.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('body[data-state=ready]').waitFor({ timeout: 30000 })
  assert.deepEqual(errors, [])
  assert.equal(await read('next'), '60')
  await press('v')
  await wait('menu-title', 'Flight complete', 18000)
  assert.ok((await read('options')).includes('60 / 60'))
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('flyby.v1.checkpoint'))), null)
  await click('explore')
  await wait('goal', 'Free flight')
  assert.equal(await page.locator('#clock').isVisible(), false)
  assert.deepEqual(errors, [])
  if (url.startsWith('file:')) assert.deepEqual(remote, [])
  console.log('Passed last gate, save clearing and continuing in free flight')
} finally {
  await browser.close()
}
