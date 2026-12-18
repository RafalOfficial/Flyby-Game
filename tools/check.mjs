// UI and storage checks on the actual deliverable. Set FLIGHT_URL to exercise a hosted build.
import { launch, open, output, url } from './browser.mjs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'

const browser = await launch()
try {
  const { page, errors, remote } = await open(browser, 1366, 768)
  const press = (key) => page.keyboard.press(key)
  const state = (s) => page.locator('body[data-state="' + s + '"]').waitFor()
  const modal = (s) => page.locator('#overlay[data-type="' + s + '"]:visible').waitFor()
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const toggle = (name) => page.getByRole('switch', { name, exact: true }).click()
  const choose = (name, value) => page.getByRole('combobox', { name, exact: true }).selectOption(value)
  const read = (id) => page.locator('#' + id).textContent()
  const visible = (id) => page.locator('#' + id).isVisible()
  const snap = (name) => page.screenshot({ path: resolve(output, name + '.png'), animations: 'disabled' })
  const tick = async () =>
    page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        ),
    )
  const clear = async () => assert.deepEqual(errors, [])
  const options = () => page.evaluate(() => JSON.parse(localStorage.getItem('flyby.v1.options')))
  const overlaps = (a, b) =>
    page.evaluate(
      ([x, y]) => {
        const A = document.querySelector(x).getBoundingClientRect()
        const B = document.querySelector(y).getBoundingClientRect()
        return !(A.left >= B.right || A.right <= B.left || A.top >= B.bottom || A.bottom <= B.top)
      },
      [a, b],
    )
  page.setDefaultTimeout(7500)
  await tick()
  await snap('start')
  assert.equal(await read('next'), '01')
  assert.equal(await read('airspeed'), '205')
  assert.equal(await read('goal-total'), ' / 60')
  await click('Kestrel 07')
  await modal('hangar')
  await tick()
  await snap('hangar')
  await click('Next aircraft')
  await click('Jade')
  await click('Use aircraft')
  await state('ready')
  await tick()
  assert.equal(await read('aircraft-name'), 'Vector F-12')
  assert.equal(await read('airspeed'), '331')
  assert.equal((await options()).colors.vector, '#1eaa8e')
  await press('b')
  await modal('hangar')
  for (const name of ['Finch', 'Moth 28', 'Marlin 04', 'Kestrel 07', 'Vector F-12']) {
    await click('Next aircraft')
    await tick()
    assert.equal(await page.locator('.picker-title h2').textContent(), name)
  }
  await press('Escape')
  await click('Settings')
  await modal('flight')
  await click('Steel')
  await choose('Sky', 'gold')
  await click('Display')
  await modal('display')
  for (const mode of ['low', 'medium', 'high', 'ultra', 'auto']) {
    await choose('Graphics', mode)
    await tick()
    assert.equal((await options()).quality, mode)
    await clear()
  }
  await choose('Frame limit', '30')
  await toggle('Show FPS')
  await toggle('Adaptive resolution')
  await choose('Units', 'true')
  await toggle('Moving map')
  await click('Controls')
  await click('Mouse steering')
  await toggle('Invert pitch')
  await toggle('Hold attitude')
  await tick()
  await snap('controls')
  await click('Done')
  await state('ready')
  await tick()
  assert.equal(await read('speed-unit'), 'MPH')
  assert.equal(await read('alt-unit'), 'FT')
  assert.equal(await visible('radar'), false)
  assert.equal(await overlaps('#actions', '#fps'), false)
  assert.equal((await options()).trim, true)
  await page.reload()
  await state('ready')
  await tick()
  assert.equal(await read('aircraft-name'), 'Vector F-12')
  await press('Space')
  await state('flying')
  await page.mouse.move(930, 350)
  await page.locator('#yoke:visible').waitFor()
  await page.waitForFunction(() => document.querySelector('#heading-value').textContent !== '000°')
  assert.ok(await visible('director'))
  await press('Escape')
  await modal('flight')
  const pausedTime = await read('clock')
  await click('Display')
  await choose('Frame limit', '60')
  await choose('Units', 'false')
  await toggle('Moving map')
  await toggle('Adaptive resolution')
  await click('Controls')
  await toggle('Invert pitch')
  await toggle('Hold attitude')
  await click('Keyboard')
  await click('Flight')
  await choose('Sky', 'clear')
  await toggle('Autopilot')
  await tick()
  assert.equal(await read('clock'), pausedTime)
  await snap('paused')
  await click('Resume flight')
  await state('flying')
  await tick()
  assert.equal(await overlaps('#flight-title', '#readout'), false)
  assert.ok(await visible('auto-indicator'))
  await page.keyboard.down('d')
  await tick()
  await page.keyboard.up('d')
  assert.equal(await visible('auto-indicator'), false)
  await press('r')
  await page.locator('#impact').waitFor({ state: 'visible' })
  await page.locator('#impact').waitFor({ state: 'hidden' })
  await press('v')
  await press('c')
  await press('c')
  await tick()
  assert.ok(await visible('cockpit'))
  await snap('cockpit')
  await page.waitForFunction(() => document.getElementById('next').textContent === '02', null, {
    timeout: 16000,
  })
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('flyby.v1.checkpoint')))
  assert.equal(save.index, 1)
  await press('c')
  await press('h')
  assert.equal(await visible('hud'), false)
  await press('h')
  await press('o')
  await modal('photo')
  const download = page.waitForEvent('download')
  await click('Save photo')
  assert.ok((await download).suggestedFilename().endsWith('.png'))
  await click('Done')
  await press('g')
  await modal('route')
  await tick()
  await snap('plan')
  await page.locator('[data-action=free]').click()
  await modal('confirm')
  await click('Continue')
  await state('flying')
  await tick()
  assert.equal(await read('goal'), 'Free flight')
  assert.ok(!(await visible('target')) && !(await visible('clock')))
  await page.reload()
  await state('ready')
  await tick()
  assert.equal(await read('next'), '02')
  assert.equal(await read('fly-label'), 'Continue flight')
  await press('Enter')
  await state('flying')
  await tick()
  assert.equal(await read('next'), '02')
  await clear()
  if (url.startsWith('file:')) assert.deepEqual(remote, [])
  console.log('Passed flight inputs, photo export, all aircraft, graphics, save and recovery')
  await page.close()
  const touch = await open(browser, 390, 844, {}, true)
  const mobile = touch.page
  mobile.setDefaultTimeout(7500)
  for (const [width, height] of [
    [360, 740],
    [844, 390],
    [768, 1024],
    [390, 844],
  ]) {
    await mobile.setViewportSize({ width, height })
    const rects = await mobile.evaluate(() => {
      const view = ['#actions', '#flight-title', '#instruments', '#radar', '#launch']
      return view.map((k) => document.querySelector(k).getBoundingClientRect().toJSON())
    })
    for (let i = 0; i < rects.length; i++) {
      const a = rects[i]
      assert.ok(
        a.x >= 0 && a.y >= 0 && a.right <= width + 1 && a.bottom <= height + 1,
        JSON.stringify({ width, height, a }),
      )
      for (const b of rects.slice(i + 1))
        assert.ok(
          a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top,
          JSON.stringify({ width, height, a, b }),
        )
    }
    await mobile.screenshot({ path: resolve(output, `mobile-${width}.png`) })
  }
  await mobile.locator('#fly').tap()
  await mobile.locator('#stick:visible').waitFor()
  const pad = await mobile.locator('#stick').boundingBox()
  const cdp = await mobile.context().newCDPSession(mobile)
  for (const [phase, x] of [
    ['touchStart', 0.51],
    ['touchMove', 0.81],
  ]) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: phase,
      touchPoints: [{ x: pad.x + pad.width * x, y: pad.y + pad.height * 0.47 }],
    })
  }
  await mobile.waitForFunction(() => document.querySelector('#heading-value').textContent !== '000°')
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await mobile.screenshot({ path: resolve(output, 'touch.png') })
  await mobile.locator('#menu-button').tap()
  await mobile.locator('#overlay[data-type="flight"]:visible').waitFor()
  await mobile.locator('[data-action=hangar]:visible').tap()
  await mobile.screenshot({ path: resolve(output, 'touch-hangar.png'), animations: 'disabled' })
  assert.deepEqual(touch.errors, [])
  if (url.startsWith('file:')) assert.deepEqual(touch.remote, [])
  console.log('Passed touch input, responsive controls and portrait hangar')
} finally {
  await browser.close()
}
