import * as T from 'three'
import { initSky } from './atmosphere.js'
import { landscape } from './terrain.js'
import { sea } from './water.js'
import { FlightCamera, airframe } from './airframe.js'
import { rings } from './rings.js'
import { forest } from './forest.js'
import { meadow } from './meadow.js'
import { scenery } from './scenery.js'
import { runway } from './runway.js'
import { flock } from './wildlife.js'
import { localShadows, flightShadow } from './shadows.js'
import { wake } from './wake.js'
import { effects } from './effects.js'
import { impactVolume } from './volume.js'
import { gouge } from './gouge.js'
import { wreckage } from './wreckage.js'
import { slowMotion } from './crash.js'
import { Fidelity, profiles } from './fidelity.js'
export class Renderer {
  constructor(canvas, assets, settings) {
    this.settings = settings
    const engine = (this.engine = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    }))
    engine.shadowMap.enabled = true
    engine.shadowMap.type = T.PCFSoftShadowMap
    engine.info.autoReset = false
    const world = (this.world = new T.Scene())
    this.sky = initSky(world, assets.textures)
    const { u } = this.sky
    this.ground = assets.map.ground
    this.shadows = localShadows(world, u)
    this.air = airframe(u, assets.fleet)
    this.effects = effects(this.air, u)
    this.volume = impactVolume(u)
    this.gouge = gouge(world, u)
    this.fragments = wreckage(this.air)
    this.flightShadow = flightShadow(this.air, u)
    this.landscape = landscape(world, u, assets.map)
    this.sea = sea(world, u)
    this.wake = wake(world)
    this.rings = rings(world, u)
    this.scenery = scenery(world, u, assets.map, assets.coast)
    this.runway = runway(world, u)
    flock(world, u)
    this.forest = forest(world, u, assets.map, assets.textures.woodland, this.scenery.collision, assets.coast)
    this.meadow = meadow(world, u, assets.map, this.scenery.collision)
    this.rig = new FlightCamera()
    this.camera = this.rig.view
    this.camera.layers.enable(1)
    this.camera.layers.enable(3)
    this.fidelity = new Fidelity()
    this.resize()
  }
  get quality() {
    return this.fidelity.profile(this.settings, innerWidth)
  }
  resize() {
    const { camera, engine, quality } = this
    const scale = Math.min(
      window.devicePixelRatio || 1,
      Math.sqrt(quality.pixels / (innerWidth * innerHeight)),
    )
    const w = Math.round(scale * this.fidelity.scale * innerWidth)
    const h = Math.round(scale * this.fidelity.scale * innerHeight)
    this.updateOverlay()
    if (engine.domElement.width !== w || engine.domElement.height !== h) engine.setSize(w, h, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    this.refresh = true
  }
  adapt(fps, target) {
    if (this.fidelity.tune(fps, target, this.settings, innerWidth)) this.resize()
    this.updateOverlay()
  }
  updateOverlay() {
    const light = this.fidelity.simple || this.quality === profiles.low
    if (document.body.dataset.light !== String(light)) document.body.dataset.light = String(light)
  }
  configure(sim) {
    this.air.select(sim.plane, this.settings.colors[sim.plane.id] || sim.plane.color)
    this.sky.change(this.settings.weather)
    this.rig.reset()
    this.fidelity.reset()
    this.resize()
  }
  async prepare(sim) {
    // Compile the hidden airport, approach lights and wingtip effects during
    // loading. Warm the low-altitude silhouette pass before the first descent.
    const { engine, air, settings, quality, camera } = this
    air.update(sim, sim, 0, settings.camera, quality.shadow)
    const shaders = Promise.all([
      engine.compileAsync(this.world, camera),
      engine.compileAsync(this.air.scene, camera),
      engine.compileAsync(this.effects.scene, camera),
      this.volume.prepare(engine, camera, this.world, air.scene),
    ])
    this.runway.prepare(engine, innerWidth < 740 || engine.capabilities.maxTextureSize < 4096)
    this.flightShadow(engine, 0, quality, true)
    await shaders
  }
  draw(sim, dt, state, hangar = false, photo = false) {
    const { engine, sky, camera, settings, quality } = this
    engine.info.reset()
    const mode = sim.crash
      ? 'cinema'
      : hangar
        ? 'hangar'
        : photo || (state === 'ready' && settings.camera === 'cockpit')
          ? 'chase'
          : settings.camera
    if (sim.crash) dt = state === 'paused' ? 0 : dt * slowMotion
    const angles = this.rig.update(sim, dt, mode, state, settings, this.ground)
    if (sim.crash) {
      // Rewind the whole moving crossing with the airframe. At contact the
      // colliding car is still under the wing, even if the replay starts late.
      sim.crash.sceneClock ??= sky.u.uClock.value
      sky.u.uClock.value = sim.crash.sceneClock + sim.crash.time
    } else if (state === 'flying' || state === 'ready' || hangar) sky.u.uClock.value += dt
    this.landscape.update(camera, quality.detail)
    this.forest(camera, quality, sim.crash ? sim : null)
    this.meadow(camera, quality.detail)
    this.scenery.update(camera, state === 'paused' ? 0 : dt, quality, sim.crash)
    this.runway.update(camera, sim)
    this.rings(sim, dt, !hangar && !photo && !sim.crash)
    const pieces = this.fragments(sim)
    this.gouge(sim)
    this.air.update(sim, angles, state === 'paused' && !hangar ? 0 : dt, mode, quality.shadow)
    const hasEffects = this.effects.update(sim, camera, pieces)
    this.wake(
      sim,
      state === 'paused' ? 0 : dt,
      camera,
      this.air.plane,
      state !== 'ready' && !hangar && !sim.recovery && mode !== 'cockpit',
    )
    this.flightShadow(
      engine,
      sim.clearance,
      quality,
      !hangar,
      !!sim.crash?.struck || sim.damage.left.lost || sim.damage.right.lost,
    )
    this.shadows(engine, camera, quality, this.refresh)
    this.sea.update(engine, camera, quality, sim, this.refresh || state === 'paused')
    this.refresh = false
    const pyro = this.volume.before(engine, camera, sim, quality)
    engine.render(this.world, camera)
    engine.autoClear = false
    if (!sim.crash && (!sim.damage.worst || mode === 'cockpit' || hangar)) engine.clearDepth()
    // Keep fine depth resolution across the world and allow a close cockpit nose.
    const near = camera.near
    if (mode === 'cockpit') {
      camera.near = 0.048
      camera.updateProjectionMatrix()
    }
    engine.render(this.air.scene, camera)
    if (pyro) this.volume.finish(engine, camera)
    if (mode === 'cockpit') {
      camera.near = near
      camera.updateProjectionMatrix()
    }
    if (hasEffects) engine.render(this.effects.scene, camera)
    engine.autoClear = true
  }
}
