// Short repeatable sample over the lighthouse and the first gate, with no simulation shortcuts.
import { launch, open, output } from './browser.mjs'
import { beginTiming, finishTiming } from './timing.mjs'
import { webkit, firefox } from 'playwright'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'

const engine = process.env.ENGINE || 'chrome'
const other = { webkit, firefox }[engine]
const browser = other ? await other.launch({ headless: true }) : await launch()
const log = []
try {
  const w = Number(process.env.WIDTH) || 1440
  const h = Number(process.env.HEIGHT) || 900
  const dpr = Number(process.env.DPR) || 2
  for (const quality of (process.env.PRESETS || 'auto,low,medium,high,ultra').split(',')) {
    const { page, errors } = await open(
      browser,
      w,
      h,
      {
        plane: process.env.PLANE || 'kestrel',
        quality,
        adaptive: process.env.FIXED !== '1',
        showFPS: true,
        cap: process.env.CAP === undefined ? 60 : Number(process.env.CAP),
        camera: process.env.CAMERA || 'chase',
      },
      false,
      dpr,
    )
    await beginTiming(page)
    await page.keyboard.press('v')
    await page.locator('#auto-indicator:visible').waitFor()
    const samples = []
    for (let i = 0; i < (Number(process.env.SAMPLE_SECONDS) || 16); i++) {
      await page.waitForTimeout(1000)
      samples.push(
        await page.evaluate(() => {
          const view = document.querySelector('#view')
          return [view.width, view.height, parseInt(document.querySelector('#fps').textContent)]
        }),
      )
    }
    const timing = await finishTiming(page, 2000)
    const result = { engine, plane: process.env.PLANE || 'kestrel', quality, w, h, dpr, timing, samples }
    console.log(JSON.stringify(result))
    log.push(result)
    assert.deepEqual(errors, [])
    assert.equal(
      await page.evaluate(() => document.querySelector('#view').getContext('webgl2').getError()),
      0,
    )
    await page.close()
  }
} finally {
  writeFileSync(resolve(output, process.env.LOG_FILE || 'performance.json'), JSON.stringify(log, null, 2))
  await browser.close()
}
