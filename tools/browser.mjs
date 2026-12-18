import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const url = process.env.FLIGHT_URL || pathToFileURL(resolve('play/Flyby.html')).href
export const output = resolve('qa')
export async function launch() {
  mkdirSync(output, { recursive: true })
  const options = { headless: true, args: ['--enable-gpu', '--mute-audio'] }
  if (process.env.BROWSER_CHANNEL) options.channel = process.env.BROWSER_CHANNEL
  else if (
    process.platform === 'win32' &&
    existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
  )
    options.channel = 'chrome'
  else options.channel = 'chromium'
  return chromium.launch(options)
}
export async function open(browser, width, height, settings = {}, touch = false, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, deviceScaleFactor })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message.slice(0, 200))
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text())
      console.error(msg.text().slice(0, 200))
    }
  })
  page.on('requestfailed', (request) => errors.push('request failed ' + request.url().slice(0, 100)))
  const remote = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) remote.push(req.url())
  })
  await page.addInitScript((opts) => {
    if (!localStorage.getItem('flyby.v1.options'))
      localStorage.setItem('flyby.v1.options', JSON.stringify({ muted: true, ...opts }))
  }, settings)
  const start = Date.now()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.locator('body[data-state="ready"]').waitFor({ timeout: 30000 })
  const gpu = await page.evaluate(() => {
    const gl = document.querySelector('#view').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'Unreported WebGL 2'
  })
  console.log(`${width}×${height} · ${gpu} · first frame ${Date.now() - start} ms`)
  return { page, errors, remote, gpu }
}
