import * as T from 'three'
import { common } from './atmosphere.js'
import { groundShadow, aircraftShadow } from './shadows.js'
import { onIsland } from './airfield.js'
import { random } from './forest.js'

const vertex =
  common +
  `
attribute vec4 patchPoint;
attribute vec3 seed;
attribute vec3 blade;
uniform float uExtent;
varying vec3 world,dye;
varying float light;
void main(){
  vec3 p=patchPoint.xyz;
  float reach=1.-smoothstep(.72*uExtent,uExtent,distance(cameraPosition,p));
  if(reach<=.001){gl_Position=vec4(0.,0.,-2.,1.);return;}
  float tone=seed.y;
  vec3 local=position*patchPoint.w*reach;
  mat2 rot=mat2(cos(seed.x),sin(seed.x),-sin(seed.x),cos(seed.x));
  local.xz=rot*local.xz;
  float hand=blade.x;
  vec3 color=mix(vec3(.237,.391,.156),vec3(.632,.711,.392),tone);
  float autumn=smoothstep(3240.,5400.,-p.z)*(1.-smoothstep(6000.,7900.,-p.z));
  float dry=smoothstep(12200.,15500.,-p.z);
  color=mix(color,vec3(.811,.671,.342),.41*dry+.57*autumn);
  color*=mix(.37,1.14,clamp(blade.y,0.,1.));
  if(hand>0.){
    vec3 petals=seed.z>.71?vec3(.93,.27,.198):seed.z>.37?vec3(1.,.693,.061):vec3(1.,.979,.875);
    color=mix(petals,vec3(1.,.526,.142),hand-1.);
  }
  if(hand>=0.){
    float breeze=sin(dot(p.xz,vec2(.891,.527))+uClock*2.176);
    local.xz+=max(0.,local.y)*vec2(.133,.086)*breeze;
  }else{
    color=mix(vec3(.227,.207,.185),vec3(.654,.624,.548),tone)*(.823+.292*position.y);
  }
  world=local+p;
  vec3 n=normal;
  n.xz=rot*n.xz;
  vec3 surface=hand<0.?n:normalize(vec3(n.x*.31,1.,n.z*.31));
  float sun=texture2D(uSunlight,chart(p)).r;
  dye=lit(color,surface,sun);
  light=hand;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const fragment =
  common +
  groundShadow +
  aircraftShadow +
  `
varying vec3 world,dye;
varying float light;
void main(){
  vec3 col=dye;
  if(light<0.){
    vec2 p=world.xz*.381+world.y*vec2(.27,.317);
    float rock=texture2D(uMineral,p).g;
    col*=.67+rock*.731;
  }
  col*=.48+.52*shelter(world);
  gl_FragColor=vec4(atmosphere(incidentLight(col,world)*aircraftShade(world),world),1.);
}`

function tuft(flowers) {
  const rng = random(flowers ? 247 : 43112)
  const pos = [],
    role = [],
    idx = []
  function vert(x, y, z, leaf = 0, light = 0) {
    pos.push(x, y, z)
    role.push(leaf, light, 0)
  }
  for (let i = 0; i < 10; i++) {
    const a = 2.4 * i,
      r = rng() * 0.327
    const c = Math.cos(a),
      s = Math.sin(a)
    const x = r * c,
      z = r * s
    const w = 0.018 + rng() * 0.027,
      h = (0.139 + rng() * 0.249) * (1 - r * 0.94)
    const k = pos.length / 3,
      lean = 0.047 + rng() * 0.127
    vert(x + s * w, -0.069, z - c * w)
    vert(x - s * w, -0.069, z + c * w)
    vert(x + c * lean * 0.289 + s * w * 0.67, h * 0.641, z + s * lean * 0.289 - c * w * 0.67, 0, 0.616)
    vert(x + c * lean * 0.289 - s * w * 0.67, h * 0.641, z + s * lean * 0.289 + c * w * 0.67, 0, 0.616)
    vert(x + c * lean, h, z + s * lean, 0, 1)
    idx.push(k, k + 1, k + 3, k, k + 3, k + 2, k + 2, k + 3, k + 4)
  }
  if (flowers)
    for (let f = 0; f < 3; f++) {
      const theta = f * 2.399,
        x = 0.169 * Math.cos(theta),
        z = 0.169 * Math.sin(theta)
      const y = 0.321 + 0.141 * rng()
      const base = pos.length / 3
      vert(x - 0.074, -0.068, z)
      vert(x - 0.056, -0.068, z + 0.035)
      vert(x + 0.009, y, z)
      vert(x - 0.011, y, z + 0.016)
      idx.push(base, base + 1, base + 3, base, base + 3, base + 2)
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + theta,
          r = 0.061
        const k = pos.length / 3
        vert(x, y, z, 2)
        vert(x + r * Math.sin(a), y + 0.033, z + r * Math.cos(a), 1)
        vert(x + r * Math.sin(a + 0.979), y + 0.023, z + r * Math.cos(a + 0.979), 1)
        idx.push(k, k + 1, k + 2)
      }
    }
  const geo = new T.BufferGeometry()
  geo.setIndex(idx)
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('blade', new T.Float32BufferAttribute(role, 3))
  geo.computeVertexNormals()
  return geo
}
function gravel() {
  const geo = new T.DodecahedronGeometry(1, 1)
  const { position: p } = geo.attributes
  const blade = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i)
    p.setXYZ(
      i,
      x * (1 + 0.139 * Math.cos(11 * z + x)),
      0.522 * y + 0.078 * Math.sin(13 * y + z) + 0.171 * x,
      0.742 * z + 0.139 * y,
    )
    blade[i * 3] = -1
  }
  geo.setAttribute('blade', new T.BufferAttribute(blade, 3))
  geo.computeVertexNormals()
  return geo
}

export function meadow(scene, u, map, collision) {
  const reach = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { ...u, uExtent: reach },
    vertexShader: vertex,
    fragmentShader: fragment,
    side: T.DoubleSide,
  })
  function bank(source, name, cap) {
    const geometry = new T.InstancedBufferGeometry()
    geometry.index = source.index
    for (const k of ['position', 'normal', 'blade']) geometry.setAttribute(k, source.attributes[k])
    const buffer = new T.InstancedInterleavedBuffer(new Float32Array(cap * 7), 7)
    buffer.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('patchPoint', new T.InterleavedBufferAttribute(buffer, 4, 0))
    geometry.setAttribute('seed', new T.InterleavedBufferAttribute(buffer, 3, 4))
    geometry.instanceCount = 0
    const mesh = new T.Mesh(geometry, material)
    mesh.layers.set(1)
    mesh.name = name
    mesh.frustumCulled = false
    scene.add(mesh)
    return { mesh, geometry, buffer, cap }
  }
  const banks = [
    bank(tuft(false), 'Meadow', 24640),
    bank(tuft(true), 'Wildflowers', 5408),
    bank(gravel(), 'Shingle', 3776),
  ]
  const tiles = new Map(),
    length = 24
  function plant(i, j, key) {
    const rng = random(key * 17627 + 34687)
    const groups = [[], [], []]
    const base = i * length,
      north = j * length
    let low = 1e5,
      high = -1e5
    for (let k = 0; k < 750; k++) {
      const x = base + length * rng(),
        z = north + length * rng(),
        y = map.height(x, z)
      if (y < -0.628 || y > 1140 || onIsland(x, z) || collision.onStreet?.(x, -z)) continue
      const slope = Math.hypot(map.height(x - 1, z) - y, map.height(x, z + 1) - y)
      const seed = rng()
      const lush = Math.sin(x * 0.631 + Math.sin(z * 0.452)) + Math.cos(z * 0.798 + x * 0.221)
      const flower = Math.sin(x * 0.371 + z * 0.116) + Math.sin(z * 0.349 - x * 0.132)
      const rock = y < 3.12 || slope > 0.573 || y > 946
      let type = rock || seed < 0.011 ? 2 : flower > 0.672 && rng() < 0.34 ? 1 : 0
      if (type === 2 ? seed > (y < 3.12 ? 0.144 : 0.067) : lush < rng() * 2 - 1.868) continue
      let scale =
        type === 2 ? 0.093 + rng() ** 4 * (rock ? 1.179 : 0.41) : 0.461 + rng() * 0.661 + lush * 0.249
      if (type !== 2 && y > 820) scale *= Math.max(0, 1 - (y - 820) / 151)
      if (scale < 0.066) continue
      groups[type].push(
        x,
        y - (type === 2 ? scale * 0.11 : 0),
        z,
        scale,
        rng() * Math.PI * 2,
        0.678 * rng() + 0.275 + 0.061 * flower,
        rng(),
      )
      low = Math.min(low, y)
      high = Math.max(high, y)
    }
    const box = new T.Box3(
      new T.Vector3(base - 1, low - 1, north - 1),
      new T.Vector3(base + length + 1, high + 2, north + length + 1),
    )
    const tile = { groups: groups.map((a) => new Float32Array(a)), box, i, j }
    tiles.set(key, tile)
    return tile
  }

  const frustum = new T.Frustum(),
    pv = new T.Matrix4(),
    bounds = new T.Box3()
  return function update(cam, detail) {
    const c = cam.position
    const radius = (reach.value = 32 + 49 * detail)
    const tx = Math.floor(c.x / length),
      tz = Math.floor(c.z / length)
    for (const [key, t] of tiles) if (Math.abs(t.i - tx) > 8 || Math.abs(t.j - tz) > 8) tiles.delete(key)
    for (const b of banks) b.geometry.instanceCount = 0
    if (c.y <= 1170) {
      pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      frustum.setFromProjectionMatrix(pv)
      const extent = Math.ceil(radius / length)
      for (let i = tx - extent; i <= tx + extent; i++)
        for (let j = tz - extent; j <= tz + extent; j++) {
          const key = i * 8192 + j
          let t = tiles.get(key)
          if (!t) {
            const x = i * length,
              z = j * length,
              y = map.height(x + length * 0.5, z + length * 0.5)
            if (y < -30 || Math.abs(c.y - y) > radius + 51) continue
            bounds.min.set(x - 1, y - 44, z - 1)
            bounds.max.set(x + length + 1, y + 44, z + length + 1)
            if (bounds.distanceToPoint(c) > radius || !frustum.intersectsBox(bounds)) continue
            t = plant(i, j, key)
          }
          if (t.box.isEmpty() || t.box.distanceToPoint(c) > radius || !frustum.intersectsBox(t.box)) continue
          for (let id = 0; id < 3; id++) {
            const { geometry: g, buffer, cap } = banks[id]
            const group = t.groups[id],
              count = group.length / 7
            if (!count || g.instanceCount + count > cap) continue
            buffer.array.set(group, g.instanceCount * 7)
            g.instanceCount += count
          }
        }
    }
    for (const { mesh, geometry, buffer } of banks) {
      mesh.visible = geometry.instanceCount > 0
      if (!mesh.visible) continue
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0, geometry.instanceCount * 7)
      buffer.needsUpdate = true
    }
  }
}
