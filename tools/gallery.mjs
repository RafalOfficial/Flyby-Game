// Capture the real renderer with a deterministic flight clock. Requires a Vite dev build.
import { createServer } from 'vite'
import { launch, output } from './browser.mjs'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'

const server = await createServer({
  server: { host: '127.0.0.1', port: 5184, strictPort: false, hmr: false },
  logLevel: 'error',
})
const target = process.argv.includes('--docs') ? resolve('docs') : output
mkdirSync(target, { recursive: true })
const browser = await launch()
try {
  await server.listen()
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('body[data-state=ready]').waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    // Keep the game loop from adding wall time while capturing a specified frame.
    const game = window.flightTest
    game.loop = () => {}
  })
  await page.evaluate(
    () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res()))),
  )
  const views = [
    ['azure-strait', 'kestrel', 0, 0, 'clear', 'chase', 'start'],
    ['flight', 'kestrel', 0, 1.24, 'clear', 'chase', 'flight'],
    ['vector', 'vector', 1, 2.94, 'gold', 'chase', 'bridge'],
    ['crown-pass', 'moth', 30, 6.72, 'clear', 'chase', 'photo'],
    ['alpine-descent', 'moth', 31, 6.84, 'gold', 'chase', 'photo'],
    ['railway', 'finch', 9, 6.36, 'clear', 'chase', 'photo'],
    ['gorge', 'vector', 37, 2.63, 'clear', 'chase', 'photo'],
    ['cockpit', 'kestrel', 2, 5.64, 'clear', 'cockpit', 'instruments'],
    ['finch', 'finch', 9, 5.68, 'clear', 'chase', 'photo'],
    ['marlin', 'marlin', 49, 4.85, 'gold', 'chase', 'photo'],
    ['afterburner', 'vector', 47, 1.96, 'gold', 'chase', 'burn'],
    ['settings', 'kestrel', 1, 0, 'clear', 'chase', 'settings'],
    ['hangar', 'vector', 0, 0, 'clear', 'chase', 'hangar'],
    ['landing', 'kestrel', 59, 29, 'clear', 'chase', 'landing'],
    ['approach', 'vector', 59, 16.14, 'clear', 'cockpit', 'landing'],
    ['water-lane', 'marlin', 59, 42.85, 'gold', 'wide', 'landing'],
    ['runway', 'vector', 59, 30, 'clear', 'chase', 'landing'],
    ['islands', 'vector', 54, 5.3, 'dusk', 'chase', 'photo'],
    ['first-person', 'moth', 3, 5.3, 'clear', 'cockpit', 'instruments'],
    ['ultralight', 'finch', 1, 5.3, 'clear', 'cockpit', 'instruments'],
    ['twin', 'marlin', 1, 5.3, 'clear', 'cockpit', 'instruments'],
    ['wing-damage', 'kestrel', 2, 1.73, 'clear', 'chase', 'wing'],
    ['impact', 'kestrel', 0, 3.3, 'clear', 'chase', 'impact'],
    ['tower-impact', 'vector', 0, 2.01, 'clear', 'chase', 'pylon'],
    ['splash', 'vector', 0, 4.64, 'gold', 'chase', 'splash'],
    ['grove', 'kestrel', 0, 2.92, 'clear', 'chase', 'grove'],
    ['hillside', 'kestrel', 0, 3.73, 'clear', 'chase', 'hillside'],
    ['mast', 'kestrel', 0, 2.71, 'clear', 'chase', 'mast'],
    ['wing-skim', 'kestrel', 0, 0.26, 'clear', 'chase', 'skim'],
  ]
  for (const [name, plane, index, time, weather, camera, kind] of views) {
    if (process.env.VIEWS && !process.env.VIEWS.split(',').includes(name)) continue
    if (
      target !== output &&
      ![
        'azure-strait',
        'flight',
        'vector',
        'crown-pass',
        'cockpit',
        'marlin',
        'approach',
        'finch',
        'settings',
        'afterburner',
        'wing-damage',
        'impact',
        'tower-impact',
        'splash',
      ].includes(name)
    )
      continue
    await page.evaluate(
      async ({ name, plane, index, time, weather, camera, kind }) => {
        const g = window.flightTest
        const renderer = g.renderer,
          s = g.settings,
          sim = g.sim
        if (g.modal) g.close(true)
        sim.reset()
        sim.setAuto(false)
        g.aircraft(plane)
        s.weather = weather
        s.camera = camera
        s.quality = 'ultra'
        s.adaptive = false
        s.muted = true
        g.launch(index, kind === 'landing', null, kind === 'start', kind === 'landing')
        sim.setAuto(['photo', 'instruments', 'landing'].includes(kind))
        const command = { bank: 0, pitch: 0, yaw: 0, thrust: 0 }
        if (kind === 'burn') Object.assign(sim, { throttle: 0.934, speed: 138 })
        if (kind === 'wing') Object.assign(sim, { x: 436.24, y: 137, z: -1044, yaw: 0, pitch: 0 })
        if (kind === 'impact') Object.assign(sim, { x: -1125, y: 62, z: -20448 })
        if (kind === 'pylon') Object.assign(sim, { x: 450, y: 145, z: -1064 })
        if (kind === 'grove') Object.assign(sim, { x: 494.51, y: 13.24, z: -723.54 })
        if (kind === 'hillside') Object.assign(sim, { x: 660.29, y: 65.87, z: -458.32 })
        if (kind === 'mast') Object.assign(sim, { x: 66, y: 9, z: -90 })
        if (kind === 'skim')
          Object.assign(sim, { y: 2.22, bank: 0.527, pitch: -0.013, speed: 28, throttle: 1 / 6 })
        if (kind === 'impact' || kind === 'splash') command.pitch = -1
        for (let j = 0; j < time * 120; ++j) {
          if (kind === 'wing' && sim.damage.right.lost)
            Object.assign(command, { pitch: 0.307, bank: -0.883, yaw: -0.228 })
          if (kind === 'burn')
            Object.assign(command, { thrust: 1, bank: Math.sin((j * 1.633) / 120) * 0.417 })
          sim.advance(1 / 120, command)
        }
        if (kind === 'wing' && !sim.damage.right.lost) throw Error('Missed pylon')
        if (kind === 'impact' && sim.crash?.hit.kind !== 'terrain') throw Error('Missed runway')
        if (kind === 'pylon' && sim.crash?.hit.kind !== 'structure') throw Error('Missed bridge')
        if (kind === 'splash' && !sim.crash?.water) throw Error('Missed water')
        if (['grove', 'hillside'].includes(kind) && sim.crash?.hit.kind !== 'tree') throw Error('Missed tree')
        if (kind === 'mast' && sim.crash?.hit.kind !== 'boat') throw Error('Missed mast')
        if (kind === 'skim' && !(sim.damage.right.level > 0 && sim.damage.right.level < 0.39))
          throw Error('Missed wingtip skim')
        renderer.configure(sim)
        renderer.rig.breeze = time
        if (kind === 'burn') Object.assign(renderer.rig, { lookX: -0.43, zoom: 1.044 })
        if (name === 'finch') renderer.rig.lookX = 0.26
        if (name === 'crown-pass') renderer.rig.lookX = -0.19
        if (name === 'marlin') renderer.rig.lookX = 0.42
        renderer.sky.u.uClock.value = time
        if (kind === 'hangar') g.open('hangar')
        if (kind === 'settings') g.open('flight')
        g.hidden = ['photo', 'bridge', 'burn'].includes(kind)
        g.sync()
        g.draw(0, performance.now())
        g.draw(0.04, performance.now() + 98)
        await document.fonts.ready
      },
      { name, plane, index, time, weather, camera, kind },
    )
    await page.screenshot({
      path: resolve(target, name + '.jpg'),
      type: 'jpeg',
      quality: 94,
      animations: 'disabled',
    })
    console.log(name)
    assert.deepEqual(errors, [])
  }
  // Scenery plates are captured from unobstructed survey cameras. They
  // exercise the same instancing, wind, vehicle clock and water as flight.
  const places = [
    ['crossing', [411, 1157, 63.2], [459, 1161, 55.4], 58],
    ['eastbound', [778, 1158, 58.5], [800, 1159, 58.4], 66],
    ['railway-tunnel', [480.6, 4035.1, 141.8], [487.8, 3997.3, 136.8], 54],
    ['port', [254, 308, 46], [446, 484, 19], 53],
    ['pier', [298, 440, 12], [349, 441, 6.1], 48],
    ['terraces', [432, 456, 37], [499, 512, 26], 51],
    ['woodland', [479, 758, 24], [519, 844, 19], 54],
    ['street', [515.36, 499.6, 30.42], [473, 511, 26], 65],
    ['train', [414, 4292, 144], [398, 4254, 136], 57],
    ['airfield', [-1063, 20274, 7], [-1036, 20287, 6.6], 48],
  ]
  for (const [name, eye, look, fov] of places) {
    if (process.env.VIEWS && !process.env.VIEWS.split(',').includes(name)) continue
    await page.evaluate(
      ({ eye, look, fov }) => {
        const g = window.flightTest,
          { renderer: r, sim, settings: s } = g
        if (g.modal) g.close(true)
        s.quality = 'ultra'
        s.weather = 'clear'
        s.muted = true
        s.adaptive = false
        g.launch(0, true)
        g.hidden = true
        sim.reset(0, true)
        r.configure(sim)
        r.air.scene.visible = false
        r.rig.update = () => {
          const cam = r.camera
          cam.position.set(eye[0], eye[2], -eye[1])
          cam.lookAt(look[0], look[2], -look[1])
          cam.fov = fov
          cam.near = 0.225
          cam.updateProjectionMatrix()
          cam.updateMatrixWorld()
          return sim
        }
        Object.assign(sim, { x: eye[0], y: eye[2], z: -eye[1], clearance: 155, free: true })
        r.sky.u.uClock.value = 6.01
        r.refresh = true
        g.sync()
        for (let i = 0; i < 3; i++) g.draw(0, performance.now())
      },
      { eye, look, fov },
    )
    await page.screenshot({
      path: resolve(target, name + '.jpg'),
      type: 'jpeg',
      quality: 94,
      animations: 'disabled',
    })
    console.log(name)
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
  await server.close()
}
