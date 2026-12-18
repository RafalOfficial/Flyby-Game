import * as T from 'three'
import { common } from './atmosphere.js'
import { floorAt } from './damage.js'
import { onIsland } from './airfield.js'

// Project the path of the low side of the hull onto the contacted terrain.
// Disconnected strips leave gaps while the airframe is airborne.
export function gouge(world, u) {
  const count = 760,
    across = 12
  const geo = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * across * 3), 3)
  const detail = new T.BufferAttribute(new Float32Array(count * across * 4), 4)
  const faces = new T.BufferAttribute(new Uint16Array(count * (across - 1) * 6), 1)
  for (const a of [position, detail, faces]) a.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', position)
  geo.setAttribute('cut', detail)
  geo.setIndex(faces)
  const mat = new T.ShaderMaterial({
    uniforms: { ...u, uSkid: { value: 0 } },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: `
      attribute vec4 cut;
      varying vec4 groove;
      varying vec3 world;
      void main(){
        world=position;
        groove=cut;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader:
      common +
      `
      varying vec4 groove;
      varying vec3 world;
      uniform float uSkid;
      void main(){
        float x=groove.x;
        vec2 st=vec2(x,groove.y);
        vec3 grit=texture2D(uMineral,world.xz*.381).rgb;
        float tear=texture2D(uMineral,st*vec2(1.168,.041)).g;
        float scratch=texture2D(uMineral,st*vec2(4.366,.029)).b;
        float distance=abs(x+.114*tear-.057);
        float edge=distance+.592*(grit.g-.45)+.528*(scratch-.5)+.233*tear;
        float channel=smoothstep(.096,.26,abs(distance-.45));
        float soot=1.-smoothstep(.047,.641,edge);
        float scrape=1.-smoothstep(.477,.931,edge);
        float outline=smoothstep(.43,.58,distance)*(1.-smoothstep(.58,.662,distance));
        vec3 color=mix(vec3(.107,.061,.031),vec3(.143,.131,.126),groove.w);
        color*=.731+.62*grit.b+tear*.429;
        color+=outline*vec3(.201,.161,.102)*grit.g;
        color*=.349+.651*channel;
        color=mix(color,vec3(.031,.026,.025),soot*.779);
        float age=uSkid-groove.z;
        if(uBurn.w>0.){
          float heat=max(0.,1.-age*.681);
          float scattered=smoothstep(.73,.822,grit.r+scratch*.251);
          color+=vec3(1.,.254,.017)*heat*heat*scattered*scrape;
        }
        float weight=clamp(soot*.526+scrape*.532+outline*.294,0.,.821);
        weight*=.734+.365*grit.b;
        gl_FragColor=vec4(color,weight);
      }
    `,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.visible = false
  mesh.name = 'Ground contact'
  mesh.frustumCulled = false
  mesh.layers.set(1)
  mesh.renderOrder = 2
  world.add(mesh)
  let vertices = 0,
    indices = 0,
    travel = 0,
    connected = false,
    lastX,
    lastZ
  let owner = null,
    processed = 0
  function section(s, x, z, time, nx, nz, width, reference = 0) {
    if (vertices >= count * across) return
    if (connected) travel += Math.hypot(x - lastX, z - lastZ)
    lastX = x
    lastZ = z
    for (let i = 0; i < across; i++) {
      const u = (i / (across - 1)) * 2 - 1
      const X = x + width * nx * u,
        Z = z + width * nz * u
      const land = floorAt(s, X, Z)
      const y =
        reference > land + 0.412
          ? Math.max(land, s.collision?.support?.(X, reference + 0.016, Z, 2) ?? land)
          : land
      position.setXYZ(vertices, X, y + 0.047, Z)
      detail.setXYZW(vertices, u, travel, time, onIsland(X, Z) || y > land + 0.3 ? 1 : 0)
      if (i > 0 && connected) {
        const a = vertices - across
        faces.array.set([a - 1, a, vertices, vertices, a - 1, vertices - 1], indices)
        indices += 6
      }
      vertices++
    }
    connected = true
  }
  function mark(s, p, t, dx, dz, width) {
    const len = Math.max(0.001, Math.hypot(dx, dz))
    dx /= len
    dz /= len
    connected = false
    for (let i = -6; i <= 6; i++) {
      const d = (width * i) / 6
      section(
        s,
        p.x + dx * d,
        p.z + dz * d,
        t,
        dz,
        -dx,
        width * Math.sqrt(Math.max(0.003, 1.005 - (i / 6) ** 2)),
      )
    }
    connected = false
  }
  function publish() {
    if (!indices) return
    for (const [a, n] of [
      [position, vertices * 3],
      [detail, vertices * 4],
      [faces, indices],
    ]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, n)
      a.needsUpdate = true
    }
    geo.setDrawRange(0, indices)
  }
  return function update(s) {
    const c = s.crash
    mesh.visible = false
    if (!c?.struck || c.water) return
    if (c !== owner || processed > c.plume.length) {
      owner = c
      connected = false
      processed = vertices = indices = travel = 0
      if (!c.inFlight) mark(s, c.hit.point, 0, c.incoming.x, c.incoming.z, 1.156 + c.energy * 1.532)
    }
    const before = processed
    for (; processed < c.plume.length; processed++) {
      const p = c.plume[processed]
      if (!p.contact || p.floor <= 0.01) {
        connected = false
        continue
      }
      const dx = p.v.x,
        dz = p.v.z,
        speed = Math.hypot(dx, dz)
      if (speed < 0.91 || (connected && (p.x - lastX) ** 2 + (p.z - lastZ) ** 2 < 0.061)) continue
      const width =
        (0.619 + c.energy * 0.974) *
        (1 + 0.127 * Math.sin(p.time * 33.1) + 0.094 * Math.cos(travel * 1.61)) *
        (connected ? 1 : 0.21)
      section(s, p.x, p.z, p.time, dz / speed, -dx / speed, width, p.floor)
    }
    if (before !== processed) publish()
    mat.uniforms.uSkid.value = c.time
    mesh.visible = indices > 0
  }
}
