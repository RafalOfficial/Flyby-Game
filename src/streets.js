import * as T from 'three'
import { common } from './atmosphere.js'
import { groundShadow, aircraftShadow } from './shadows.js'

// A lane follows the same diagonal as the triangles of the height field.
// Sample the corners of the pavement separately on steep transverse slopes.
export function pavingMaterial(uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader:
      common +
      `
  varying vec3 world;
  varying vec4 pavement;
  attribute float kind;
  void main(){
    world=position;
    pavement=vec4(uv,kind,texture2D(uSunlight,chart(world)).r);
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`,
    fragmentShader:
      common +
      groundShadow +
      aircraftShadow +
      `
  varying vec3 world;
  varying vec4 pavement;
  float randomPaver(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1439,.11369,.074862));
    v+=dot(v,v.yzx+29.39);
    return fract((v.x+v.z)*v.y);
  }
  void main(){
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    float dist=distance(cameraPosition,world);
    float fade=1.-smoothstep(175.,629.,dist);
    vec2 p=pavement.xy;
    float edge=abs(p.y);
    vec3 grit=texture2D(uMineral,world.xz*.169).rgb;
    float kind=pavement.z;
    vec3 hue;
    if(kind<.5 && edge<2.31){
      hue=vec3(.41,.405,.381)*(.943+.165*(grit.g-.372));
      float tire=abs(abs(edge-1.071)-.624);
      hue*=1.-.117*(1.-smoothstep(.0,.277,tire))*fade;
      float aa=clamp(fwidth(p.y)*.5,.008,.44);
      float stripe=1.-smoothstep(.048,.051+aa,abs(edge-2.083));
      float dash=(1.-smoothstep(.063,.071+aa,edge))*step(2.612,mod(p.x+1.02,4.675));
      float crosswalk=step(.51,mod(edge+.12,.72))*step(1.3,mod(p.x+49.36,59.1))*step(mod(p.x+49.36,59.1),2.749);
      hue=mix(hue,vec3(.902,.883,.763),max(.618*crosswalk,max(.817*dash,.64*stripe))*fade);
      hue*=1.-smoothstep(2.129,2.321,edge)*.26;
    }else{
      vec2 grid=p*vec2(1.62,2.81);
      if(kind>1.5)grid*=.655;
      grid.x+=mod(floor(grid.y),2.)*.5;
      float grain=randomPaver(floor(grid));
      float f=1.-smoothstep(.294,1.56,length(fwidth(grid)));
      float joints=smoothstep(.87,.981,max(fract(grid.x),fract(grid.y)));
      vec3 color=kind>1.5?vec3(.772,.636,.507):vec3(.867,.807,.711);
      if(edge<2.56&&kind<.5)color=vec3(.712,.653,.573);
      hue=color*(.89+.224*grit.r+f*((grain-.51)*.119-.252*joints));
    }
    float shade=pavement.w*(.287+.713*shelter(world+n*.331));
    vec3 col=lit(hue,n,shade)*aircraftShade(world);
    gl_FragColor=vec4(atmosphere(incidentLight(col,world),world),1.);
  }`,
  })
}

export function lanes(b, map, material, originX, originN, angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const pos = [],
    uv = [],
    kind = [],
    indices = []
  function grade(x, n) {
    // Correct bilinear interpolation along the diagonal through each cell.
    const ax = Math.floor(x / 8) * 8,
      an = Math.floor(n / 8) * 8
    const x1 = (x - ax) * 0.125,
      n1 = (n - an) * 0.125
    if (x1 + n1 <= 1)
      return map.height(ax, -an) * (1 - x1 - n1) + map.height(ax + 8, -an) * x1 + map.height(ax, -an - 8) * n1
    return (
      map.height(ax + 8, -an - 8) * (x1 + n1 - 1) +
      map.height(ax, -an - 8) * (1 - x1) +
      map.height(ax + 8, -an) * (1 - n1)
    )
  }
  function vertex(x, n, y, t, u, v) {
    pos.push(x, y, -n)
    uv.push(u, v)
    kind.push(t)
  }
  function join(start, width) {
    for (let j = 0; j < width - 1; j++) {
      const a = start + j
      indices.push(a, a + width, a + 1, a + 1, a + width, a + width + 1)
    }
  }
  function street(U, V, length, a) {
    const x0 = originX + c * U - s * V,
      n0 = originN + c * V + s * U
    const C = Math.cos(a),
      S = Math.sin(a)
    const width = 3.128
    const across = [-width, -2.36, -2.309, 0, 2.309, 2.36, width]
    let prev = null
    const count = Math.ceil(length / 3.47)
    const along = a === angle
    for (let i = 0; i <= count; i++) {
      const k = (i * length) / count
      const x = x0 + k * C,
        n = n0 + k * S
      const h = grade(x, n)
      if (h < 1.46 || (prev != null && Math.abs(prev - h) > 1.64)) {
        prev = null
        continue
      }
      const first = kind.length
      const center = along ? 29.55 : 18.5
      const cross = Math.abs(((k + center - (along ? 9.85 : 9.25)) % (2 * center)) - center)
      for (const off of across) {
        const X = x - off * S,
          N = n + off * C
        const bevel = Math.abs(off) > 2.35 && cross > 3.169 ? 0.121 : 0
        vertex(X, N, grade(X, N) + (along ? 0.196 : 0.144) + bevel, 0, k, off)
      }
      if (prev != null) join(first - across.length, across.length)
      prev = h
    }
  }
  function doorstep(x, n, y, d, a, space) {
    // A narrow plinth and steps close the gap on the downhill side.
    const s = Math.sin(a),
      c = Math.cos(a)
    const start = kind.length
    const reach = Math.max(1.63, space - d * 0.5 - 2.95)
    for (const v of [
      -0.316,
      0.63,
      1.09,
      1.09 + (reach - 1.09) * 0.426,
      1.09 + (reach - 1.09) * 0.729,
      reach,
    ]) {
      for (const u of [-1.77, 0, 1.77]) {
        const X = x + u * c + (v + d * 0.5) * s,
          N = n + u * s - (v + d * 0.5) * c
        const base = grade(X, N) + 0.091
        const h = T.MathUtils.lerp(y + 0.021, base, Math.max(0, Math.min(1, (v - 1.09) / (reach - 1.09))))
        vertex(X, N, h, 1, u, v)
      }
      if (kind.length > start + 3) join(kind.length - 6, 3)
    }
    for (const j of [0, 2]) {
      for (let i = 0; i < 5; i++) {
        const a = start + i * 3 + j,
          b = a + 3,
          k = kind.length
        for (const z of [a, b]) vertex(pos[z * 3], -pos[z * 3 + 2], pos[z * 3 + 1] - 5, 2, uv[z * 2 + 1], -5)
        indices.push(a, b, k, k, b, k + 1)
      }
    }
  }
  function plaza(x, n, y, w, d) {
    const start = kind.length
    const columns = Math.ceil(w / 3),
      rows = Math.ceil(d / 3)
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const u = (i / columns - 0.5) * w,
          v = (j / rows - 0.5) * d
        vertex(x + u, n + v, Math.max(grade(x + u, n + v) + 0.169, y), 2, u, v)
      }
      if (j) join(start + (j - 1) * (columns + 1), columns + 1)
    }
  }
  function finish() {
    if (!indices.length) return
    const geo = new T.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setAttribute('kind', new T.Float32BufferAttribute(kind, 1))
    geo.computeBoundingSphere()
    const mesh = new T.Mesh(geo, material)
    mesh.name = 'Terraced streets'
    b.scene.add(mesh)
    b.objects.push(mesh)
  }
  return { street, doorstep, plaza, finish }
}

// Keep the planted trees in the forest's instance and collision buffers.
// This spatial index also keeps wild grass off paving and out of parked cars.
export function gardens(collision) {
  const blocks = new Map(),
    trees = []
  const key = (i, j) => i * 8192 + j
  const get = (x, n) => blocks.get(key(Math.floor(x / 128), Math.floor(n / 128)))
  function register(x, n, angle, columns, rows) {
    const block = { x, n, columns, rows, c: Math.cos(angle), s: Math.sin(angle), plots: [] }
    const h = Math.ceil(Math.hypot(columns * 9.85, rows * 9.25) + 22)
    for (let i = Math.floor((x - h) / 128); i <= Math.floor((x + h) / 128); i++)
      for (let j = Math.floor((n - h) / 128); j <= Math.floor((n + h) / 128); j++) {
        const id = key(i, j)
        if (!blocks.has(id)) blocks.set(id, [])
        blocks.get(id).push(block)
      }
    return block
  }
  function inTown(x, n, wild) {
    const list = get(x, n)
    if (!list) return false
    for (const b of list) {
      const dx = x - b.x,
        dn = n - b.n
      const u = dx * b.c + dn * b.s + 9.85 * b.columns
      const v = dn * b.c - dx * b.s + 9.25 * b.rows
      if (u < -10 || v < -10 || u > 19.7 * b.columns - 9 || v > 18.5 * b.rows - 8) continue
      if (wild) return true
      const a = (u - 9.85) / 59.1,
        k = (v - 9.25) / 37
      if (Math.abs(a - Math.round(a)) < 0.055 || Math.abs(k - Math.round(k)) < 0.088) return true
      for (const row of b.plots) if (Math.abs(x - row.x) < row.r && Math.abs(n - row.n) < row.r) return true
    }
    return false
  }
  collision.onStreet = (x, n) => inTown(x, n, false)
  collision.town = (x, n) => inTown(x, n, true)
  collision.plantings = trees
  return { register, trees }
}
