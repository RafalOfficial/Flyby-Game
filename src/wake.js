import * as T from 'three'
import { clamp, damp } from './flight.js'

// In local airframe coordinates, just behind each tip.
const tips = {
  kestrel: [5, 0.413, 0.67],
  vector: [5.962, 0.2, 3.7],
  finch: [5.14, 1.62, 0.59],
  moth: [4.73, 1.55, 0.09],
  marlin: [7.56, 1.62, 0.76],
}
const count = 66
function ribbon(world) {
  const geo = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 6), 3).setUsage(T.DynamicDrawUsage)
  const opacity = new T.BufferAttribute(new Float32Array(count * 2), 1).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', position)
  geo.setAttribute('opacity', opacity)
  const index = []
  for (let i = 0; i < count - 1; i++) {
    const a = 2 * i
    index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
  }
  geo.setIndex(index)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
    attribute float opacity;
    varying float edge,strength;
    void main() {
      strength=opacity;
      edge=float(gl_VertexID%2)*2.-1.;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying float edge,strength;
    void main() {
      float a=strength*(1.-smoothstep(.0,.99,abs(edge)));
      gl_FragColor=vec4(.9,.967,1.,a);
    }`,
  })
  const mesh = new T.Mesh(geo, material)
  mesh.frustumCulled = false
  mesh.layers.set(1)
  mesh.renderOrder = 5
  mesh.visible = false
  world.add(mesh)
  const history = Array.from({ length: count }, () => ({ p: new T.Vector3(), a: 0, age: 10 }))
  const tip = new T.Vector3(),
    eye = new T.Vector3(),
    delta = new T.Vector3(),
    side = new T.Vector3()
  let previous = 0,
    width = 0
  return (sim, dt, camera, plane, sign, visible) => {
    if (!visible) {
      mesh.visible = false
      previous = 0
      return
    }
    const [x, y, z] = tips[sim.plane.id]
    tip
      .set(sign * x, y, z)
      .applyQuaternion(plane.quaternion)
      .add(plane.position)
    if (!previous || tip.distanceToSquared(history[0].p) > 625) {
      for (const row of history) {
        row.p.copy(tip)
        row.a = 0
        row.age = 10
      }
      width = 0
    }
    const fast = sim.speed / sim.plane.max
    const load = Math.abs(sim.bank) * 0.9 + Math.abs(sim.pitchRate) * 0.89 + Math.max(0, fast - 0.69) * 1.44
    width = damp(width, clamp((load - 0.3) * 0.65, 0, 0.54), 6, dt)
    if (dt) {
      for (let j = count - 1; j > 0; j--) {
        history[j].p.copy(history[j - 1].p)
        history[j].a = history[j - 1].a
        history[j].age = history[j - 1].age + dt
      }
      history[0].p.copy(tip)
      history[0].a = width
      history[0].age = 0
      previous = sim.elapsed
    }
    let visibleVapor = false
    for (let j = 0; j < count; j++) {
      const row = history[j]
      const age = Math.min(row.age / 0.762, 1)
      const a = row.a * (1 - age) ** 2
      if (a > 0.01) visibleVapor = true
      eye.copy(camera.position).sub(row.p)
      delta.copy(history[Math.min(count - 1, j + 1)].p).sub(history[Math.max(0, j - 1)].p)
      side
        .crossVectors(delta, eye)
        .normalize()
        .multiplyScalar(0.055 + age * 0.294)
      const f = age * age * (0.27 * Math.sin(age * 7 + sim.elapsed * 0.9) - 0.48)
      position.setXYZ(j * 2, row.p.x - side.x, row.p.y - side.y + f, row.p.z - side.z)
      position.setXYZ(j * 2 + 1, row.p.x + side.x, row.p.y + side.y + f, row.p.z + side.z)
      opacity.setX(j * 2, a)
      opacity.setX(j * 2 + 1, a)
    }
    mesh.visible = visibleVapor
    position.needsUpdate = opacity.needsUpdate = true
  }
}

export function wake(world) {
  const left = ribbon(world),
    right = ribbon(world)
  return (sim, dt, camera, plane, visible) => {
    left(sim, dt, camera, plane, -1, visible && !sim.damage.left.lost)
    right(sim, dt, camera, plane, 1, visible && !sim.damage.right.lost)
  }
}
