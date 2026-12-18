import * as T from 'three'
import { W, H, CELL, WEST, SOUTH } from './elevation.js'
import { common, uniform } from './atmosphere.js'
import { groundShadow, aircraftShadow } from './shadows.js'

const terrainVertex =
  common +
  `
uniform highp sampler2D uRelief;
uniform float uStride;
uniform float uRange;
attribute vec2 offset;
varying vec3 world,norm;
varying float sun;
float height(vec2 p) {
  return texelFetch(uRelief,clamp(ivec2(p),ivec2(0),ivec2(2048,3584)),0).r;
}
void main() {
  vec2 grid=offset+position.xz*uStride;
  vec2 xz=(grid*8.-origin)*vec2(1.,-1.);
  float h=height(grid);
  float away=length(cameraPosition.xz-xz);
  float blend=smoothstep(.57, .842,away/uRange);
  vec2 odd=mod(grid/(2.*uStride),1.)*uStride*2.;
  odd.y=-odd.y;
  // As an 8 m sample moves into the next tile level, glide onto its parent edge.
  float coarse=(height(grid+odd)+height(grid-odd))*.5;
  h=mix(h,coarse,blend);
  vec2 d=vec2(1.,0.);
  norm=normalize(vec3(height(grid-d)-height(grid+d),16.,height(grid+d.yx)-height(grid-d.yx)));
  world=vec3(xz.x,h+position.y*uStride*6.,xz.y);
  sun=texture2D(uSunlight,(grid+.5)/mapSize).r;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const terrainFragment =
  common +
  groundShadow +
  aircraftShadow +
  `
varying vec3 world,norm;
varying float sun;
// Recover a small world-space perturbation from the already sampled height fields.
vec3 microNormal(vec3 n,float height){
  vec3 dx=dFdx(world),dy=dFdy(world);
  vec3 tx=cross(dy,n),ty=cross(n,dx);
  float det=dot(dx,tx);
  vec3 slope=(dFdx(height)*tx+dFdy(height)*ty)*sign(det)/max(1.e-5,abs(det));
  return normalize(n-slope/(1.+length(slope)*2.1));
}
void main(){
  if(world.y<-.12) discard;
  vec3 n=normalize(norm);
  float alt=world.y;
  vec2 p=world.xz+world.y*vec2(.34,.65);
  vec3 large=texture2D(uMineral,p/1712.).rgb;
  vec3 small=texture2D(uMineral,p/126.).rgb;
  vec3 fine=texture2D(uMineral,p/23.).rgb;
  vec3 stone=texture2D(uMineral,(world.xz+world.yy*vec2(.79,-1.03))/328.).rgb;
  float slope=1.-n.y;
  vec3 weight=n*n;
  weight*=weight;
  weight/=dot(weight,vec3(1.));
  vec3 sideX=texture2D(uMineral,world.zy/119.).rgb;
  vec3 sideZ=texture2D(uMineral,world.xy/152.).rgb;
  small=small*weight.y+sideX*weight.x+sideZ*weight.z;
  float cliff=smoothstep(.109,.289,slope+(large.r-.5)*.24+(stone.r-.5)*.21+(small.r-.5)*.12);
  float ridge=large.b*.41+stone.b*.31+small.g*.16+fine.r*.12;
  float dry=smoothstep(12200.,15500.,-world.z)*smoothstep(.19,.62,large.r);
  float autumn=smoothstep(3240.,5400.,-world.z)*(1.-smoothstep(6000.,7900.,-world.z));
  vec3 meadow=mix(vec3(.149,.296,.202),vec3(.633,.691,.322),smoothstep(.18,.72,large.g*.41+large.b*.33+small.b*.26));
  meadow=mix(meadow,vec3(.795,.588,.286),dry*.59);
  meadow=mix(meadow,meadow*vec3(1.49,1.04,.61),autumn);
  meadow=mix(meadow,vec3(.162,.314,.215),smoothstep(220.,920.,alt)*.49);
  meadow*=.71+.21*large.r+.22*small.g+.21*fine.g;
  vec3 rock=mix(vec3(.254,.265,.255),vec3(.84,.774,.65),ridge);
  rock*=.47+small.r*.38+stone.r*.41+fine.r*.19;
  float bed=alt*.185+dot(world.xz,vec2(.102,-.043))+stone.b*7.+large.g*19.;
  float seams=1.-smoothstep(.0,.13+min(.19,fwidth(bed)*.17),abs(sin(bed)));
  rock*=1.+.085*sin(bed*.5)-.16*seams;
  rock*=.84+.19*smoothstep(.04,.51,small.r)+.061*small.b;
  rock=mix(rock,rock*vec3(1.42,.84,.64),dry);
  float alpine=alt+176.*(large.b-.5)+128.*(small.r-.5);
  vec3 ground=mix(meadow,rock,max(cliff,smoothstep(891.,1280.,alpine)));
  float snow=smoothstep(1024.,1323.,alpine-slope*464.+small.b*196.-n.x*126.);
  ground=mix(ground,vec3(.872,.912,.973)*(.897+.13*small.g+.08*fine.r),snow);
  vec3 beach=mix(vec3(.692,.526,.352),vec3(1.,.945,.768),.28+ridge*.6);
  float shore=(1.-smoothstep(2.,11.,alt+small.b*6.))*(1.-smoothstep(.021,.34,slope));
  ground=mix(ground,beach,shore);
  ground*=.68+.32*smoothstep(0.,2.2,alt);
  float nearWeight=1.-smoothstep(42.,228.,distance(cameraPosition,world));
  if(nearWeight>0.){
    vec3 chips=texture2D(uMineral,p*.194).rgb;
    vec3 needles=texture2D(uMineral,p*vec2(.702,.513)).rgb;
    float blades=(chips.b-.481)*.498+(needles.g-.386)*.409;
    ground*=1.+nearWeight*(blades*(1.-snow)+.226*(chips.g-.431));
    ground=mix(ground,ground*vec3(.923,.772,.649),nearWeight*shore*smoothstep(.417,.656,chips.r));
  }
  float height=.116*fine.r+.56*small.r+1.12*stone.r-.061*seams;
  vec3 detail=microNormal(n,height);
  n=normalize(mix(n,detail,.11+.79*cliff+.089*snow));
  vec3 light=lit(ground,n,sun*shelter(world));
  light*=.863+.217*smoothstep(.11,.59,texture2D(uMineral,world.xz/5980.+uClock*.00032).b);
  vec3 highlight=max(vec3(.0),light-.764);
  light+=highlight/(1.+highlight*3.86)-highlight;
  gl_FragColor=vec4(atmosphere(incidentLight(light,world)*aircraftShade(world),world),1.);
}`

// A fixed 512 m patch has five resolutions, all drawn from the same elevation grid.
const patch = 64
function tileMesh(level, capacity, u) {
  const size = patch >> level
  const geo = new T.InstancedBufferGeometry()
  const vertices = [],
    indices = []
  const edge = [[], [], [], []]
  for (let j = 0; j <= size; j++)
    for (let i = 0; i <= size; i++) {
      const k = vertices.length / 3
      vertices.push(i, 0, j)
      if (i === 0) edge[0].push(k)
      if (j === 0) edge[1].push(k)
      if (i === size) edge[2].push(k)
      if (j === size) edge[3].push(k)
      if (i < size && j < size) indices.push(k, k + 1, k + size + 1, k + 1, k + size + 2, k + size + 1)
    }
  for (const border of edge) {
    let prev = -1,
      prevTop = -1
    for (const k of border) {
      const next = vertices.length / 3
      vertices.push(vertices[k * 3], -1, vertices[k * 3 + 2])
      if (prev >= 0) indices.push(k, prev, next, k, prevTop, prev)
      prev = next
      prevTop = k
    }
  }
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const offset = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2)
  offset.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('offset', offset)
  const mat = new T.ShaderMaterial({
    uniforms: { ...u, uStride: uniform(1 << level), uRange: uniform(1) },
    vertexShader: terrainVertex,
    fragmentShader: terrainFragment,
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return { mesh, offset, geo }
}

const ranges = [1210, 2430, 4790, 8100, 12800]
export function landscape(scene, u, map) {
  const raw = map.elevation
  const data = new Float32Array(raw.length)
  const shallow = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) {
    data[i] = raw[i] * 0.25
    shallow[i] = Math.min(255, Math.max(0, 128 - raw[i]))
  }
  const relief = new T.DataTexture(data, W, H, T.RedFormat, T.FloatType)
  relief.needsUpdate = true
  u.uRelief = uniform(relief)
  const depth = new T.DataTexture(shallow, W, H, T.RedFormat)
  depth.minFilter = depth.magFilter = T.LinearFilter
  depth.needsUpdate = true
  u.uDepth = uniform(depth)
  const tiles = []
  for (let y = 0; y < H - 1; y += patch)
    for (let x = 0; x < W - 1; x += patch) {
      let max = -100
      for (let i = 0; i <= patch; i++)
        for (let j = (y + i) * W + x; j <= (y + i) * W + x + patch; j++) max = Math.max(max, data[j])
      if (max < -0.1) continue
      const box = new T.Box3(
        new T.Vector3(x * CELL + WEST, -10, SOUTH - (y + patch) * CELL),
        new T.Vector3((x + patch) * CELL + WEST, max + 12, SOUTH - y * CELL),
      )
      tiles.push({ x, y, box, cx: box.min.x + 256, cz: box.min.z + 256 })
    }
  const levels = ranges.map((_, i) => tileMesh(i, tiles.length, u))
  levels.forEach((l) => scene.add(l.mesh))
  const frustum = new T.Frustum(),
    pv = new T.Matrix4()
  function update(cam, detail) {
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    frustum.setFromProjectionMatrix(pv)
    for (let i = 0; i < levels.length; i++) {
      const level = levels[i]
      level.geo.instanceCount = 0
      level.mesh.material.uniforms.uRange.value = ranges[i] * detail
    }
    const p = cam.position
    for (const tile of tiles) {
      const d = Math.hypot(tile.cx - p.x, tile.cz - p.z)
      if (d > 12600 || !frustum.intersectsBox(tile.box)) continue
      let level = 0
      while (level < 4 && d > ranges[level] * detail) level++
      const { geo, offset } = levels[level]
      offset.setXY(geo.instanceCount++, tile.x, tile.y)
    }
    for (const level of levels) {
      level.mesh.visible = level.geo.instanceCount > 0
      level.offset.needsUpdate = true
    }
  }
  return { update }
}
