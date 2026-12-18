// Repeatable stress scenes for the live renderer. Unlike test:flight these
// advance the simulation by a fixed amount per draw and bypass the FPS cap.
import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { launch, output } from './browser.mjs'

const presets = (process.env.PRESETS || 'high,ultra').split(',')
for (const name of presets) assert.ok(['low', 'medium', 'high', 'ultra'].includes(name), name)
const views = {
  bridge: [
    [69, 1159, 58],
    [184, 1163, 55],
  ],
  portal: [
    [753, 1159, 62],
    [797, 1160, 58],
  ],
  marina: [
    [258, 307, 45],
    [413, 492, 28],
  ],
  village: [
    [463, 412, 45],
    [529, 531, 27],
  ],
  grove: [
    [484, 761, 23],
    [526, 840, 19],
  ],
  viaduct: [
    [126, 3932, 397],
    [182, 4186, 301],
  ],
}
const server = await createServer({
  server: { host: '127.0.0.1', port: 5191, hmr: false },
  logLevel: 'error',
})
const browser = await launch()
const results = []
const faults = []
try {
  await server.listen()
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('pageerror', (err) => faults.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') faults.push(msg.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('body[data-state=ready]').waitFor()
  await page.evaluate(async () => {
    const g = window.flightTest
    g.loop = () => {}
    const raf = () => new Promise((resolve) => requestAnimationFrame(resolve))
    await raf()
    await raf()
    g.settings.muted = true
    g.settings.adaptive = false
    const { sim, renderer: r } = g
    function setup(quality, plane) {
      g.settings.quality = quality
      sim.reset()
      g.aircraft(plane)
      g.launch(0)
      g.hidden = true
      sim.setAuto(false)
      r.configure(sim)
    }
    const draw = (dt = 0) => {
      g.sync()
      g.draw(dt, performance.now())
    }
    function advance(ticks, pitch = 0) {
      const command = { bank: 0, pitch, yaw: 0, thrust: 0 }
      for (let j = 0; j < ticks; j++) sim.advance(1 / 120, command)
    }
    function strike(name) {
      const pose = {
        runway: { x: -1125, y: 62, z: -20448 },
        tower: { x: 450, y: 145, z: -1064 },
        tree: { x: 494.51, y: 13.24, z: -723.54 },
        water: {},
      }
      Object.assign(sim, pose[name])
      draw()
      draw(1 / 60)
      for (let i = 0; i < 1800 && !sim.crash; i++) advance(1, name === 'runway' || name === 'water' ? -1 : 0)
      const kind = sim.crash?.hit.kind
      const contacts = {
        runway: ['terrain'],
        tower: ['structure'],
        tree: ['tree', 'leaves'],
        water: ['water'],
      }
      if (!contacts[name].includes(kind)) throw Error('Unexpected ' + name + ' contact with ' + kind)
      if ((name === 'water') !== !sim.crash.response.fire) throw Error('Unexpected ignition for ' + name)
    }
    async function measure(count, skip, step) {
      const stamps = []
      for (let i = 0; i <= count + skip; i++) {
        await raf()
        step(i / (count + skip))
        if (i >= skip) stamps.push(performance.now())
      }
      const gaps = stamps
        .slice(1)
        .map((t, i) => t - stamps[i])
        .sort((a, b) => a - b)
      const gl = r.engine.getContext()
      if (gl.getError() || gl.isContextLost()) throw Error('WebGL failure')
      return {
        width: gl.drawingBufferWidth,
        height: gl.drawingBufferHeight,
        intervals: gaps.length,
        fps: +((1000 * count) / (stamps.at(-1) - stamps[0])).toFixed(2),
        p95Ms: +gaps[Math.floor(0.95 * count)].toFixed(2),
        maxMs: +gaps.at(-1).toFixed(2),
      }
    }
    window.runScene = async ({ quality, name, view }) => {
      setup(quality, name === 'tower' || name === 'water' ? 'vector' : 'kestrel')
      if (!view) {
        strike(name)
        const timing = await measure(294, 0, () => {
          advance(2)
          draw(1 / 60)
        })
        if (!sim.crash?.struck || !sim.crash.dropped.size) throw Error('Missing breakup')
        advance(10)
        draw()
        if (sim.crash || sim.retries !== 1) throw Error('Automatic recovery failed')
        return timing
      }
      const [eye, look] = view
      const original = r.rig.update
      let progress = 0
      r.rig.update = () => {
        const cam = r.camera
        cam.position.set(
          eye[0] + progress * (look[0] - eye[0]),
          eye[2],
          -eye[1] - progress * (look[1] - eye[1]),
        )
        cam.lookAt(look[0], look[2], -look[1])
        cam.fov = 57
        cam.near = 0.225
        cam.updateProjectionMatrix()
        cam.updateMatrixWorld()
        return sim
      }
      Object.assign(sim, { x: eye[0], y: eye[2], z: -eye[1], clearance: 55, free: true })
      r.air.scene.visible = false
      try {
        draw()
        return await measure(170, 30, (t) => {
          progress = 0.19 * t
          draw(1 / 60)
        })
      } finally {
        r.rig.update = original
        r.air.scene.visible = true
      }
    }
    window.repeatSplash = (skip) => {
      for (const plane of ['vector', 'kestrel', 'finch', 'moth', 'marlin']) {
        setup('high', plane)
        strike('water')
        const parts = () => {
          draw(1 / 60)
          return r.fragments(sim)
        }
        if (parts().size) throw Error('Premature debris')
        advance(78)
        if (sim.crash.failures[0].delay > sim.crash.time && parts().size) throw Error('Early joint release')
        advance(23)
        if (!parts().size) throw Error('No debris for ' + plane)
        advance(70)
        const pieces = parts()
        if (!pieces.get('WingL') || !pieces.get('WingR') || !pieces.shards.length)
          throw Error('Missing wing or shards')
        advance(178)
        parts()
        if (skip) g.action('recover')
        else advance(252)
        const cleared = parts()
        if (sim.crash || sim.retries !== 1 || cleared.size || cleared.shards.length)
          throw Error('Failed debris cleanup')
      }
      const { memory, programs } = r.engine.info
      return {
        ...memory,
        programs: programs.length,
        children: r.air.scene.children.length,
        gl: r.engine.getContext().getError(),
      }
    }
  })
  // Exercise the first impact before any warm-up scene can hide shader stalls.
  for (const quality of presets) {
    for (const name of ['runway', 'tower', 'tree', 'water', ...Object.keys(views)]) {
      const row = await page.evaluate((options) => window.runScene(options), {
        quality,
        name,
        view: views[name],
      })
      results.push({ quality, name, ...row })
      console.log(quality, name, row.fps + ' FPS', row.p95Ms + ' ms p95', row.maxMs + ' ms max')
    }
  }
  const cycles = []
  for (let i = 0; i < 6; i++) {
    const counters = await page.evaluate((skip) => window.repeatSplash(skip), i % 2 === 1)
    assert.equal(counters.gl, 0)
    cycles.push(counters)
  }
  writeFileSync(resolve(output, 'renderer.json'), JSON.stringify({ results, cycles, faults }, null, 2))
  assert.deepEqual(faults, [])
  // The first pass can still be filling local caches. After that all five
  // aircraft should reuse their geometry, textures and shader variants.
  for (const cycle of cycles.slice(2)) assert.deepEqual(cycle, cycles[1])
  console.log('30 water recoveries, stable counts', cycles.at(-1))
} finally {
  await browser.close()
  await server.close()
}
