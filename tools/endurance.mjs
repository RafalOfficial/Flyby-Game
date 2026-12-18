// Real-time end-to-end flight. Use an isolated browser profile, no account, sound muted.
import { launch, open, output, url } from './browser.mjs'
import { appendFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { beginTiming, finishTiming } from './timing.mjs'
const browser = await launch()
const out = resolve(output, process.env.LOG_FILE || 'endurance.jsonl')
try {
  const { page, errors, remote, gpu } = await open(
    browser,
    Number(process.env.WIDTH) || 1920,
    Number(process.env.HEIGHT) || 1080,
    { showFPS: true, quality: process.env.QUALITY || 'auto', plane: process.env.PLANE || 'kestrel' },
  )
  const viewport = page.viewportSize()
  writeFileSync(
    out,
    JSON.stringify({
      start: new Date(),
      gpu,
      viewport,
      build: url.startsWith('file:') ? 'portable' : 'web',
      plane: process.env.PLANE || 'kestrel',
      quality: process.env.QUALITY || 'auto',
    }) + '\n',
  )
  await beginTiming(page)
  // Keep the expensive work out of the frame loop. Only the test browser
  // collects slow-frame diagnostics, with no script URLs or device paths.
  await page.evaluate(() => {
    window.slowFrames = []
    if (!window.PerformanceObserver?.supportedEntryTypes?.includes('long-animation-frame')) return
    const observer = new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries()) {
        const scripts = entry.scripts || []
        window.slowFrames.push({
          time: +entry.startTime.toFixed(1),
          duration: +entry.duration.toFixed(1),
          scriptsMs: +scripts.reduce((sum, script) => sum + script.duration, 0).toFixed(1),
          layoutMs: +scripts.reduce((sum, script) => sum + script.forcedStyleAndLayoutDuration, 0).toFixed(1),
        })
      }
    })
    observer.observe({ type: 'long-animation-frame' })
  })
  await page.keyboard.press('v')
  const start = Date.now()
  let prev = 0
  while (Date.now() - start < 1800000) {
    await new Promise((resolve) => setTimeout(resolve, 5000))
    const sample = await page.evaluate(() => {
      const val = (id) => document.getElementById(id)?.textContent
      const canvas = document.querySelector('#view')
      const mark = JSON.parse(localStorage.getItem('flyby.v1.checkpoint'))
      const stamps = window.submissionTimes
      const start = window.lastSampleFrame || 1
      let worst = 0
      const gaps = []
      for (let i = start; i < stamps.length; i++) {
        const interval = stamps[i] - stamps[i - 1]
        worst = Math.max(worst, interval)
        if (interval > 50) gaps.push({ time: +stamps[i - 1].toFixed(1), duration: +interval.toFixed(1) })
      }
      window.lastSampleFrame = stamps.length
      const slowFrames = window.slowFrames.splice(0)
      return {
        elapsed: val('clock'),
        next: Number(val('next')),
        completed: mark?.index || 0,
        centres: mark?.centres,
        retries: mark?.retries,
        view: [canvas.width, canvas.height],
        fps: parseFloat(val('fps')),
        frames: stamps.length,
        longestMs: +worst.toFixed(2),
        gaps: gaps.length ? gaps : undefined,
        slowFrames: slowFrames.length ? slowFrames : undefined,
        alt: val('altitude'),
        state: document.body.dataset.state,
        menu: val('menu-title'),
        heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6),
      }
    })
    sample.wall = (Date.now() - start) * 0.001
    appendFileSync(out, JSON.stringify(sample) + '\n')
    if (sample.next !== prev || sample.state !== 'flying') console.log(JSON.stringify(sample))
    prev = sample.next
    if (sample.state !== 'flying') break
    assert.deepEqual(errors, [])
  }
  await page.screenshot({ path: resolve(output, 'endurance.png') })
  assert.equal(await page.locator('#menu-title').textContent(), 'Flight complete')
  const report = await page.locator('#options').innerText()
  console.log(report)
  const timing = await finishTiming(page)
  console.log(timing)
  appendFileSync(out, JSON.stringify({ finish: report, timing, errors }) + '\n')
  assert.ok(report.includes('60 / 60'))
  assert.match(report, /Centre passes\s+60/i)
  assert.match(report, /Recoveries\s+0/i)
  await page.locator('[data-action="explore"]').click()
  await page.locator('body[data-state=flying]').waitFor()
  await page.waitForFunction(() => document.querySelector('#goal')?.textContent === 'Free flight')
  assert.equal(await page.locator('#clock').isVisible(), false)
  assert.deepEqual(errors, [])
  if (url.startsWith('file:')) assert.deepEqual(remote, [])
} finally {
  await browser.close()
}
