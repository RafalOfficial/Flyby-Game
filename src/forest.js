import * as T from 'three'
import { common, uniform } from './atmosphere.js'
import { grove } from './grove.js'

const vertex =
  common +
  `
uniform float uFar;
uniform float uVolume;
uniform vec4 uFocus;
uniform vec3 uStruckTree;
uniform bool uCasting;
attribute vec4 tree;
attribute vec2 species;
varying vec2 coords;
varying float shade,tint,fade;
varying vec3 world;
void main(){
  vec3 p=tree.xyz;
  float away=length(cameraPosition-p);
  fade=uCasting?1.:1.-smoothstep(uFar*.71,uFar,away);
  if(!uCasting&&uVolume>0.){
    float radius=uVolume*(.857+.143*species.y);
    if(away<radius*.904){
      gl_Position=vec4(0.,0.,-2.,1.);
      return;
    }
    fade*=smoothstep(radius*.904,radius,away);
  }
  if(!uCasting&&uFocus.w>0.&&away<146.){
    vec3 axis=uFocus.xyz-cameraPosition;
    vec2 delta=p.xz-cameraPosition.xz;
    float along=dot(delta,axis.xz)/max(1.,dot(axis.xz,axis.xz));
    vec3 ray=cameraPosition+axis*clamp(along,0.,1.);
    // Keep the struck tree at the wreck. Cull foreground crowns by
    // their projected width and keep leaves out of the near plane.
    if(ray.y<p.y+tree.w*1.13){
      float gap=length(p.xz-ray.xz);
      float side=smoothstep(.33*tree.w+1.,.51*tree.w+1.9,gap);
      float lens=smoothstep(.32*tree.w+1.3,.52*tree.w+2.,length(delta));
      float struck=distance(uStruckTree.xy,p.xz)<.12?uStruckTree.z:0.;
      float behind=smoothstep(.985,1.122,along);
      fade*=min(lens,max(struck,max(behind,side)));
    }
  }
  float size=tree.w*(.59+.41*fade);
  vec2 view=normalize(cameraPosition.xz-p.xz);
  vec3 right=vec3(view.y,0.,-view.x);
  float signX=dot(vec3(-1.,0.,0.),right)<0. ? -1. : 1.;
  vec2 local=vec2(uv.x,1.-uv.y);
  if(signX<0.) local.x=1.-local.x;
  coords=(vec2(mod(species.x,4.),floor(species.x*.25))+.016+local*.968)*vec2(.25,.5);
  shade=texture2D(uSunlight,chart(p)).r;
  tint=species.y;
  world=p+size*(position.x*right+vec3(0.,uv.y-.068,0.));
  world.xz+=view*size*uv.y*min(.42,(cameraPosition.y-p.y)/away*.45);
  world.x+=uv.y*.048*sin(uClock*1.57+p.x+.057*p.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const fragment =
  common +
  `
uniform sampler2D uTrees;
varying vec2 coords;
varying float shade,tint,fade;
varying vec3 world;
void main(){
  vec4 leaf=texture2D(uTrees,coords);
  if(fade<=.001||leaf.a<.32+(1.-fade)*.68) discard;
  vec3 col=leaf.rgb*vec3(.86+.27*tint,.91+.19*tint,1.12-.09*tint);
  float autumn=smoothstep(3270.,4900.,-world.z)*(1.-smoothstep(6250.,7770.,-world.z));
  col=mix(col,col.g*mix(vec3(1.71,1.33,.51),vec3(1.65,.58,.23),tint),autumn*smoothstep(.18,.73,tint));
  col*=mix(uShade*1.016,uWarm,shade);
  col+=uShade*.052;
  gl_FragColor=vec4(atmosphere(col,world),1.);
}`

export function random(seed) {
  let s = seed | 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0
    return (s >>> 0) / 4294967296
  }
}

// A patch caches its trees on first approach. Deterministic cell seeds survive eviction.
const size = 448
const nearTown = (x, n) => Math.hypot((x - 512) * 0.87, n - 514) < 202 || Math.hypot(x + 342, n - 482) < 64
export function forest(scene, u, map, atlas, collision, kit) {
  const tiles = new Map()
  const plane = new T.PlaneGeometry(1, 1)
  const mat = new T.ShaderMaterial({
    uniforms: {
      ...u,
      uTrees: uniform(atlas),
      uFar: uniform(3300),
      uVolume: uniform(0),
      uFocus: uniform(new T.Vector4(0, 0, 0, 0)),
      uStruckTree: uniform(new T.Vector3()),
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    side: T.DoubleSide,
  })
  const volume = kit ? grove(scene, u, kit, mat.uniforms) : null
  const frustum = new T.Frustum(),
    pv = new T.Matrix4(),
    bounds = new T.Box3()
  // Fill the surrounding cache a tile at a time between visible additions.
  // Looking over a wing can otherwise expose many unprepared tiles at once.
  const ring = []
  for (let i = -11; i <= 11; i++) for (let j = -11; j <= 11; j++) ring.push([i, j, i * i + j * j])
  ring.sort((a, b) => a[2] - b[2])
  let cursor = 0,
    frame = 0,
    lastCell = Infinity,
    lastRange = 0
  function make(x0, z0, key) {
    const rng = random(key * 17 + 32431)
    const trees = [],
      species = []
    for (let i = 0; i < 2410; i++) {
      const x = x0 + rng() * size,
        z = z0 + rng() * size
      const y = map.height(x, z)
      if (y < 4 || y > 1033) continue
      const dx = map.height(x + 4, z) - map.height(x - 4, z)
      const dz = map.height(x, z + 4) - map.height(x, z - 4)
      if (dx * dx + dz * dz > 38) continue
      const coverage =
        0.43 +
        0.19 * Math.sin(x * 0.021 + Math.cos(z * 0.035)) +
        0.23 * Math.cos(z * 0.025 - x * 0.008) +
        0.21 * Math.sin((x + z) * 0.073) +
        0.078 * Math.sin((x - z) * 0.011)
      if (coverage < rng() * 0.7 || (y > 761 && y + rng() * 272 > 1033)) continue
      const town = nearTown(x, -z)
      if ((town && rng() < 0.89) || collision(x, y + 3, z)) continue
      let kind = Math.floor(rng() * 4)
      const conifer = y > 263 + rng() * 162 || (z < -3200 && z > -14600) || rng() < 0.421
      if (conifer) kind += 4
      else if (town) kind = 2
      const h = (0.61 + rng() * 0.66) * (conifer ? 19 : kind === 2 ? 14 : 13)
      const tone = rng()
      // A trunk can stand well under a bridge while its crown pokes
      // through the roadway. Reserve space for its mature canopy too.
      if (collision.town?.(x, -z) || collision(x, y + h * 0.735, z, h * 0.364)) continue
      trees.push(x, y - 0.47, z, h)
      species.push(kind, tone)
    }
    if (collision.plantings)
      for (const plant of collision.plantings) {
        const { x, y, z, h, kind, tint } = plant
        if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue
        trees.push(x, y - 0.354, z, h)
        species.push(kind, tint)
      }
    const geo = new T.InstancedBufferGeometry()
    geo.index = plane.index
    geo.setAttribute('position', plane.attributes.position)
    geo.setAttribute('uv', plane.attributes.uv)
    geo.setAttribute('tree', new T.InstancedBufferAttribute(new Float32Array(trees), 4))
    geo.setAttribute('species', new T.InstancedBufferAttribute(new Float32Array(species), 2))
    const group = new T.Mesh(geo, mat)
    geo.boundingSphere = new T.Sphere(new T.Vector3(x0 + size / 2, 529, z0 + size / 2), 642)
    group.layers.set(1)
    group.layers.enable(2)
    group.renderOrder = 1
    scene.add(group)
    const tile = { x: x0, z: z0, group, geo, count: trees.length / 4 }
    tiles.set(key, tile)
    return tile
  }
  // Inspect the exact same instance buffers as the renderer. Only a few
  // trunks can be within a wingspan. Cache that list across physics ticks
  // and across cameras, even when the relevant tile is behind the view.
  let lastX = Infinity,
    lastZ = Infinity
  const nearby = []
  function near(x, z) {
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 < 25) return nearby.length > 0
    lastX = x
    lastZ = z
    nearby.length = 0
    const reach = 24
    for (let i = Math.floor((x - reach) / size); i <= Math.floor((x + reach) / size); i++)
      for (let j = Math.floor((z - reach) / size); j <= Math.floor((z + reach) / size); j++) {
        const key = i * 1000 + j
        const tile = tiles.get(key) || make(i * size, j * size, key)
        const a = tile.geo.attributes.tree.array,
          b = tile.geo.attributes.species.array
        for (let k = 0; k < a.length; k += 4) {
          if ((x - a[k]) ** 2 + (z - a[k + 2]) ** 2 > reach * reach) continue
          nearby.push({ x: a[k], y: a[k + 1], z: a[k + 2], h: a[k + 3], pine: b[k / 2] >= 4 })
        }
      }
    return nearby.length > 0
  }
  function probe(x, y, z, r) {
    let twig = null
    for (const tree of nearby) {
      const { x: tx, y: ty, z: tz, h, pine } = tree
      const f = (y - ty) / h
      if (f < -r / h || f > (pine ? 0.87 : 0.78) + r / h) continue
      const dx = x - tx,
        dz = z - tz,
        d = dx * dx + dz * dz
      if (d > (r + h * 0.32) ** 2) continue
      const trunk = h * (pine ? 0.019 : 0.027) * Math.max(0.45, 1 - f)
      const solid = f < (pine ? 0.66 : 0.43) && d < (trunk + r) ** 2
      const canopy = pine
        ? 0.205 * Math.max(0.04, 1 - f)
        : 0.247 * Math.sqrt(Math.max(0, 1 - ((f - 0.49) / 0.29) ** 2))
      const width = (solid ? trunk : f > 0.17 ? canopy * h : 0) + r
      if (!solid && (f < 0.17 || d > width * width)) continue
      const len = Math.sqrt(d) || 0.00001
      const contact = {
        kind: solid ? 'tree' : 'leaves',
        nx: dx / len,
        ny: 0,
        nz: dz / len,
        depth: width - len,
        tree,
      }
      if (solid) return contact
      twig = contact
    }
    return twig
  }
  function update(cam, quality, focus) {
    const center = mat.uniforms.uFocus.value
    if (focus) {
      center.set(focus.x, focus.y, focus.z, 1)
      const { time, hit } = focus.crash
      const trunk = mat.uniforms.uStruckTree.value
      if (hit.tree) trunk.set(hit.tree.x, hit.tree.z, 1 - T.MathUtils.smoothstep(time, 0.12, 0.49))
      else trunk.z = 0
    } else center.w = 0
    const p = cam.position
    const radius = quality.range
    const count = tiles.size
    mat.uniforms.uFar.value = radius
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    frustum.setFromProjectionMatrix(pv)
    volume?.begin(cam, quality, frustum, focus)
    for (const [key, tile] of tiles) {
      tile.group.visible = false
      if (Math.hypot(tile.x + size / 2 - p.x, tile.z + size / 2 - p.z) > radius + 2550) {
        scene.remove(tile.group)
        tile.geo.dispose()
        tiles.delete(key)
      }
    }
    for (let i = Math.floor((p.x - radius) / size); i <= Math.floor((p.x + radius) / size); i++)
      for (let j = Math.floor((p.z - radius) / size); j <= Math.floor((p.z + radius) / size); j++) {
        const x = i * size,
          z = j * size,
          key = i * 1000 + j
        if (Math.hypot(x + size / 2 - p.x, z + size / 2 - p.z) > radius + size * 0.72) continue
        bounds.min.set(x - 18, 0, z - 18)
        bounds.max.set(x + size + 18, 1080, z + size + 18)
        if (
          !frustum.intersectsBox(bounds) &&
          (!quality.shadow || Math.hypot(x + size / 2 - p.x, z + size / 2 - p.z) > 1930)
        )
          continue
        const tile = tiles.get(key) || make(x, z, key)
        // All collidable trees must be visible up close, even on Low.
        const range = Math.hypot(x + size / 2 - p.x, z + size / 2 - p.z)
        const coverage = 1 - (1 - quality.forest) * Math.min(1, Math.max(0, (range - 474) / 358))
        tile.geo.instanceCount = Math.floor(coverage * tile.count)
        tile.group.visible = tile.geo.instanceCount > 0
        volume?.gather(tile, size)
      }
    volume?.finish()
    const ix = Math.floor(p.x / size),
      iz = Math.floor(p.z / size)
    if (ix * 1000 + iz !== lastCell || radius !== lastRange) {
      lastCell = ix * 1000 + iz
      lastRange = radius
      cursor = 0
    }
    if (++frame % 3 !== 0 || tiles.size > count) return
    while (cursor < ring.length) {
      const [dx, dz, d2] = ring[cursor++]
      if (d2 * size * size > (radius + size * 1.25) ** 2) {
        cursor = ring.length
        break
      }
      const x = ix + dx,
        z = iz + dz,
        key = x * 1000 + z
      if (tiles.has(key)) continue
      const tile = make(x * size, z * size, key)
      tile.group.visible = false
      break
    }
  }
  return Object.assign(update, { near, probe })
}
