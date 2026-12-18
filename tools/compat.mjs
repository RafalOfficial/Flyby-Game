// Smoke-test an actual production build in additional browser engines.
// With no arguments this checks Chromium. Additional engines require their own installation.
import { chromium, firefox, webkit } from 'playwright'
import { output, url } from './browser.mjs'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const requested = process.argv.slice(2)
mkdirSync(output, { recursive: true })
for (const name of requested.length ? requested : ['chromium']) {
  const b = { chromium, chrome: chromium, msedge: chromium, firefox, webkit }[name]
  let browser
  let page
  const errors = []
  try {
    const options = { headless: true }
    if (b === chromium) {
      options.channel = name
      options.args = ['--enable-gpu', '--mute-audio']
    }
    browser = await b.launch(options)
    page = await browser.newPage({ viewport: { width: 1176, height: 720 }, deviceScaleFactor: 1 })
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text().slice(0, 200))
    })
    await page.addInitScript((preset) => {
      try {
        localStorage.setItem(
          'flyby.v1.options',
          JSON.stringify({ muted: true, showFPS: true, quality: preset }),
        )
      } catch {}
    }, process.env.QUALITY || 'low')
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    const meta = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      return {
        webgl2: !!gl,
        renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        streams: !!window.DecompressionStream,
      }
    })
    console.log(name, browser.version(), meta)
    await page.waitForFunction(
      () => document.body.dataset.state === 'ready' || !document.querySelector('#loader button').hidden,
      null,
      { timeout: 35000 },
    )
    if (!meta.webgl2) {
      const reason = await page.locator('#loading-status').innerText()
      assert.match(reason, /WebGL 2/)
      console.log(name, 'WebGL 2 unavailable on this host. Unsupported-browser message verified.')
      continue
    }
    assert.deepEqual(errors, [])
    assert.equal(
      await page.evaluate(() => document.querySelector('#view').getContext('webgl2').getError()),
      0,
    )
    const press = (key) => page.keyboard.press(key)
    await press('Space')
    await page.locator('body[data-state=flying] #hud:visible').waitFor({ timeout: 8000 })
    await page.keyboard.down('s')
    try {
      await page.locator('body[data-crash=true] #replay:visible').waitFor({ timeout: 25000 })
    } finally {
      await page.keyboard.up('s')
    }
    await page.waitForFunction(
      () => Number(document.querySelector('#crash-title').style.opacity) > 0.45,
      null,
      { timeout: 9000 },
    )
    await page.screenshot({ path: resolve(output, 'crash-' + name + '.png') })
    await press('r')
    await page.locator('body[data-crash=false] #hud:visible').waitFor({ timeout: 8000 })
    assert.equal(await page.locator('#next').textContent(), '01')
    assert.equal(
      await page.evaluate(() => document.querySelector('#view').getContext('webgl2').getError()),
      0,
    )
    await press('v')
    await page.locator('body[data-state=flying] #auto-indicator:visible').waitFor({ timeout: 8000 })
    await press('c')
    await press('c')
    await page.locator('#cockpit:visible').waitFor({ timeout: 8000 })
    await page.waitForFunction(() => document.querySelector('#next').textContent === '02', null, {
      timeout: 58000,
    })
    await page.screenshot({ path: resolve(output, 'engine-' + name + '.png') })
    await press('Escape')
    await page.locator('#overlay[data-type=flight]:visible').waitFor({ timeout: 9000 })
    await page.locator('[data-action=resume]').click()
    await page.locator('body[data-state=flying]').waitFor({ timeout: 9000 })
    assert.deepEqual(errors, [])
    console.log(name, 'Passed startup, splash, R, autopilot, cockpit, first checkpoint and pause')
  } catch (err) {
    process.exitCode = 1
    console.error(name, err.message.slice(0, 600), errors.slice(0, 3))
    if (page) await page.screenshot({ path: resolve(output, 'error-' + name + '.png') }).catch(() => {})
  } finally {
    await browser?.close()
  }
}
