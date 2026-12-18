import * as T from 'three'
import { common } from './atmosphere.js'
import { groundShadow, aircraftShadow } from './shadows.js'
import { crossing } from './tunnels.js'

// One mesh per authored level. Face roles are stored on UV.x in the Blender
// file. Convert linear glTF colours to the display-space palette used here.
const prepared = new WeakSet()
export function geometryFor(kit, key) {
  const g = kit[key]
  if (!g) throw Error('Missing coastal asset ' + key)
  if (prepared.has(g)) return g
  const { color, uv } = g.attributes
  const data = new Uint8Array(color.count * 4)
  const curve = new T.Color()
  for (let i = 0; i < color.count; i++) {
    curve.setRGB(color.getX(i), color.getY(i), color.getZ(i)).convertLinearToSRGB()
    data[i * 4] = Math.round(255 * curve.r)
    data[i * 4 + 1] = Math.round(255 * curve.g)
    data[i * 4 + 2] = Math.round(255 * curve.b)
    data[i * 4 + 3] = Math.round(uv.getX(i))
  }
  g.setAttribute('pigment', new T.Uint8BufferAttribute(data, 4, true))
  g.deleteAttribute('color')
  g.deleteAttribute('uv')
  prepared.add(g)
  return g
}

const vert =
  common +
  `
attribute vec4 pigment;
varying vec3 world,paint,N,local;
varying vec4 style;
void main(){
  float role=floor(pigment.a*255.+.5);
  mat4 object=modelMatrix*instanceMatrix;
  mat3 basis=mat3(object);
  local=position;
  vec3 p=position;
  vec3 topo=normal;
  if(role>=32.){
    float axle=floor(role/32.);
    role=mod(role,32.);
    float radius=axle<3.?.354:axle<5.?.407:.365;
    float station=axle==1.?1.336:axle==2.?-1.399:axle==3.?1.42:
                  axle==4.?-1.464:axle==5.?1.563:-1.52;
    float phase=object[3].x*basis[2].x/radius;
    mat2 rollTyre=mat2(cos(phase),sin(phase),-sin(phase),cos(phase));
    vec2 center=vec2(radius,station);
    p.yz=rollTyre*(p.yz-center)+center;
    topo.yz=rollTyre*topo.yz;
  }
  if(role==13.||role==14.){
    float billow=sin(uClock*1.33+object[3].x*.173+position.z*.729);
    p.x+=.043*billow*sin(.174*position.y);
  }
  world=(object*vec4(p,1.)).xyz;
  vec3 s=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
  N=normalize(basis*(topo/max(vec3(.00001),s)));
  float sun=texture2D(uSunlight,chart(world)).r;
  float roll=fract(sin(dot(floor(object[3].xz),vec2(.1597,.918)))*3371.1);
  vec3 base=pigment.rgb;
  if(role==1.||role==11.||role==14.||role==15.){
    float shade=max(base.r,max(base.g,base.b));
    base=instanceColor*(shade/.925);
  }
  if(role==6.){
    float v=fract(roll*5.211);
    vec3 tiles=mix(vec3(.617,.223,.126),vec3(.994,.52,.264),v);
    if(roll<.116)tiles=vec3(.29,.326,.361);
    base=tiles*(base.r/.69);
  }
  if(role==7.) {
    vec3 frame=roll>.76?vec3(.416,.142,.094):roll>.48?vec3(.093,.31,.334):roll>.182?vec3(.203,.31,.129):vec3(.19,.254,.379);
    base=frame*(base.g/.386);
  }
  paint=base;
  style=vec4(role,sun,roll,length(cameraPosition-world));
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const frag =
  common +
  groundShadow +
  aircraftShadow +
  `
varying vec3 world,paint,N,local;
varying vec4 style;
float hash12(vec2 p){
  vec3 v=fract(p.xyx*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);
  return fract((v.x+v.y)*v.z);
}
void main(){
  if(world.y<-.028)discard;
  vec3 n=normalize(N);
  if(!gl_FrontFacing)n=-n;
  vec3 eye=normalize(cameraPosition-world);
  vec3 ray=reflect(-eye,n);
  float role=floor(style.x+.5), roll=style.z;
  float reach=1.-smoothstep(122.,527.,style.w);
  vec3 hue=paint;
  float gloss=.0;
  float clearcoat=0.;
  float metal=0.;
  float scatter=0.;
  float face=1.-abs(dot(n,eye));
  float rim=face*face*face;
  float litWindow=0.;
  if(role==2.||role==17.){
    float glass=role==2.?1.:.77;
    vec3 reflected=mix(vec3(.086,.172,.182),skyLight(ray),smoothstep(-.16,.41,ray.y));
    hue=mix(hue,reflected,glass*(.39+.567*rim));
    gloss=.89;
    clearcoat=.064+.29*rim;
    if(role==17.){
      float t=hash12(floor(local.xz*vec2(.34,.36)+local.y*.233)+vec2(roll*6.));
      litWindow=smoothstep(.04,.66,uTwilight)*step(.42,t);
    }
  }else if(role==3.){
    hue=mix(hue,skyLight(ray),.39);
    gloss=1.;
    metal=.347;
  }else if(role==1.){
    gloss=.667;
    clearcoat=.039+.257*rim;
  }else if(role==13.||role==14.){
    scatter=.414*abs(dot(n,uSun))+.17;
    hue*=1.+.041*cos(local.y*3.726+local.z*.447);
  }else if(role==15.) gloss=.275;
  if(reach>0.){
    vec2 sampleUV=vec2(world.x+world.z*.317+world.y*.28,world.z+world.y*.746);
    float grain=texture2D(uMineral,sampleUV*.141).g-.45;
    if(role==6.){
      vec2 tiles=vec2(local.x*4.18,abs(local.z)*3.17);
      float fade=1.-smoothstep(.297,1.4,length(fwidth(tiles)));
      float v=fract(tiles.y);
      float line=1.-smoothstep(.014,.11,v);
      float ridge=cos(tiles.x*6.2832);
      float variation=hash12(floor(tiles));
      hue*=1.+reach*(grain*.166+fade*(.164*variation+.087*ridge-.047-line*.326));
    }
    if(role==10.||role==11.||role==18.){
      float ao=mix(clamp(.689+local.y*.127,.48,1.),1.,1.-smoothstep(-11.,-2.,local.y));
      if(role==10.||role==18.){
        vec2 st=vec2((local.x+local.z)*1.084,local.y*2.88);
        st.x+=mod(floor(st.y),2.)*.5;
        float fade=1.-smoothstep(.2,1.24,length(fwidth(st)));
        float lines=step(.94,max(fract(st.x),fract(st.y)));
        hue*=1.+reach*fade*(.143*(hash12(floor(st))-.5)-.174*lines);
      }
      hue*=mix(1.,ao*(1.+grain*.223),reach);
    }
    if(role==12.)hue*=1.+reach*(grain*.245+.057*sin(local.z*83.+local.x*67.));
    if(role==15.)hue*=1.+reach*grain*.25;
    if(role==16.)hue*=.79+reach*grain*.186;
    if(role==23.){
      vec2 ballast=world.xz*12.;
      vec2 cell=floor(ballast);
      float stone=hash12(cell);
      float bevel=smoothstep(.22,.53,length(fract(ballast)-.5));
      float fade=1.-smoothstep(.42,1.4,length(fwidth(ballast)));
      float line=abs(abs(local.z)-3.53);
      float soil=smoothstep(1.47,2.24,line);
      hue*=.862+grain*.603+fade*((stone-.41)*.64-bevel*.144)+.15*soil;
    }
  }
  if(role==20.){
    float z=abs(world.z+${crossing.n.toFixed(1)});
    vec2 dx=fwidth(world.xz);
    vec3 surface=texture2D(uMineral,world.xz*.19).rgb;
    float grit=hash12(floor(world.xz*36.));
    float rubber=1.-smoothstep(.15,.83,abs(abs(z-(z>5.?7.12:2.81))-.82));
    hue*=.955+.32*(surface.g-.51)+.116*(surface.r-.4)-.114*rubber+.087*(grit-.5)*(1.-smoothstep(.01,.08,length(dx)));
    float aa=clamp(dx.y*.54,.008,.68);
    float stripe=1.-smoothstep(.079,.079+aa,abs(z-4.998));
    float line=1.-smoothstep(.093,.093+aa,abs(z-9.432));
    float inside=1.-smoothstep(.065,.065+aa,abs(z-1.152));
    float dash=1.-smoothstep(2.11,2.117+dx.x*.42,abs(mod(world.x+9.,9.588)-4.794));
    float fade=clamp(.24/(.11+aa),0.,1.);
    hue=mix(hue,vec3(.94,.934,.872),max(line,stripe*dash)*fade);
    hue=mix(hue,vec3(1.,.693,.112),inside*fade);
  }
  float sh=style.y;
  if(style.w<1210.)sh*=.31+.69*shelter(world+n*.92);
  float sheen=pow(max(0.,dot(ray,uSun)),mix(25.,139.,gloss));
  vec3 color=lit(hue,n,sh)*1.057+hue*scatter*.53*uWarm;
  if(role==10.)color+=hue*uShade*.196;
  color+=uWarm*(metal*.41+sheen*gloss*2.81)*sh;
  color+=skyLight(ray)*clearcoat;
  color+=vec3(.81,.496,.189)*litWindow;
  // Fade car paint, glass reflections and road markings as they pass the
  // arch. Headlamps, signals and the tunnel lighting still emit light.
  if(abs(world.z+${crossing.n.toFixed(1)})<10.36 && world.y>54.36 && world.y<58.26){
    float distanceIn=max(${crossing.west.toFixed(3)}-world.x,world.x-${crossing.east.toFixed(3)});
    color*=1.-.91*smoothstep(-.4,11.,distanceIn);
  }
  if(role==4.||role==5.||role==21.)color+=hue*(role==5.?.568:.44+uTwilight*1.49);
  if(role==22.){
    float t=uClock*.934+roll*6.28;
    float flash=pow(max(0.,dot(normalize(local.xz),vec2(cos(t),sin(t)))),5.);
    float glass=.737+.263*sin(local.y*23.4);
    color=mix(vec3(.092,.268,.314),vec3(1.,.823,.453),.133+.411*uTwilight)
       +vec3(1.,.851,.587)*glass*flash*(1.021+uTwilight*1.071);
  }
  gl_FragColor=vec4(atmosphere(incidentLight(color,world)*aircraftShade(world),world),1.);
}`
export function colorRGB(out, hex, k = 1) {
  return out.setRGB((k * ((hex >> 16) & 255)) / 255, (k * ((hex >> 8) & 255)) / 255, (k * (hex & 255)) / 255)
}
export function batch(scene, geometry, mat, capacity, layer = 0) {
  const mesh = new T.InstancedMesh(geometry, mat, capacity)
  mesh.frustumCulled = false
  mesh.layers.set(layer)
  mesh.count = 0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0, new T.Color(1, 1, 1))
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  return mesh
}
export function publish(mesh) {
  mesh.visible = mesh.count > 0
  if (!mesh.visible) return
  for (const [buffer, n] of [
    [mesh.instanceMatrix, 16],
    [mesh.instanceColor, 3],
  ]) {
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0, mesh.count * n)
    buffer.needsUpdate = true
  }
}

// During the cached sun pass a cheaper silhouette mesh writes depth only.
// Static houses and sailboats all use the same few draw buffers per model.
export function coastalModels(scene, u, kit) {
  if (!kit) return null
  const mat = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: vert,
    fragmentShader: frag,
    side: T.DoubleSide,
  })
  const depth = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false })
  const families = new Map(),
    hulls = []
  const frustum = new T.Frustum(),
    pv = new T.Matrix4(),
    check = new T.Sphere()
  const sunOrigin = new T.Vector3(1e6, 0, 0)
  const glint = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 uv0;
      varying vec3 pos;
      void main(){
        uv0=uv*2.-1.;
        pos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:
      common +
      `
      varying vec2 uv0;
      varying vec3 pos;
      void main(){
        float noise=texture2D(uSwell,pos.xz*.137+uClock*vec2(.049,.016)).g;
        float aa=texture2D(uMineral,pos.xz*.39-uClock*.041).r;
        float v=length(uv0);
        float edge=abs(v-.704-.064*sin(29.*v-uClock*2.)-.134*(noise-.5));
        float shade=1.-smoothstep(.59,.87,v);
        float foam=(1.-smoothstep(.01,.115,edge))*(.20+noise*aa);
        float fade=1.-smoothstep(186.,760.,distance(cameraPosition,pos));
        if(fade==0.||v>.997)discard;
        vec3 col=mix(vec3(.016,.131,.153),vec3(.891,.984,1.),smoothstep(.08,.38,foam));
        gl_FragColor=vec4(col,max(.46*shade,foam)*fade);
      }`,
  })
  const contact = batch(scene, new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glint, 512, 1)
  contact.name = 'Boats · waterline'
  function vessel(name, x, n, scale, angle, paint, moored) {
    const row = add(name, x, n, 0, angle, paint, scale, scale, scale, 169, 688, 2880)
    const yaw = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle)
    const width = name === 'Duo' ? 8.94 : name === 'Targa' ? 6.277 : 5.076
    const ring = new T.Matrix4().compose(
      new T.Vector3(x, 0.049, -n),
      yaw,
      new T.Vector3(scale * width, 1, scale * (name === 'Targa' ? 20.43 : 17.32)),
    )
    hulls.push({ row, angle, scale, ring, phase: x * 13.504 + n * 0.314, moored })
  }
  const yaw = new T.Quaternion(),
    Y = new T.Vector3(0, 1, 0)
  function add(name, x, n, y, angle, paint, w = 1, d = 1, h = 1, near = 168, mid = 588, far = 3440) {
    if (!families.has(name)) families.set(name, { name, items: [], meshes: null })
    const { items } = families.get(name)
    const matrix = new T.Matrix4().compose(
      new T.Vector3(x, y, -n),
      yaw.setFromAxisAngle(Y, angle),
      new T.Vector3(w, h, d),
    )
    const entry = { matrix, paint: colorRGB(new T.Color(), paint), near, mid, far }
    items.push(entry)
    return entry
  }
  function prepare(f) {
    const count = f.items.length
    f.meshes = [0, 1, 2].map((level) => batch(scene, geometryFor(kit, f.name + level), mat, count))
    for (const [i, mesh] of f.meshes.entries()) mesh.name = f.name + ' · ' + i
    const geo = f.meshes[0].geometry
    if (!geo.boundingSphere) geo.computeBoundingSphere()
    f.bounds = geo.boundingSphere
    if (!['Comet', 'Ferry', 'Roamer', 'Carriage', 'Express', 'Cab'].includes(f.name)) {
      const proxy = new T.InstancedMesh(kit[f.name + '2'], depth, count)
      proxy.name = f.name + ' · shadows'
      proxy.layers.set(2)
      proxy.frustumCulled = false
      f.proxy = proxy
      scene.add(proxy)
    }
  }
  function update(cam, quality) {
    const detail = quality.detail * (quality.detail >= 1 ? 1.08 : 1)
    const c = cam.position
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    frustum.setFromProjectionMatrix(pv)
    const refresh = sunOrigin.distanceToSquared(c) > 162 ** 2
    if (refresh) sunOrigin.copy(c)
    const time = u.uClock?.value || 0
    contact.count = 0
    for (const { row, angle, scale, ring, phase, moored } of hulls) {
      const e = row.matrix.elements
      if ((c.x - e[12]) ** 2 + c.y * c.y + (c.z - e[14]) ** 2 > 760 ** 2) continue
      const t = time + phase,
        amount = moored ? 0.48 : 1
      const x = e[12],
        z = e[14]
      row.matrix
        .makeRotationFromEuler(
          orient.set(0.017 * amount * Math.sin(t * 0.92), angle, 0.033 * amount * Math.cos(t * 1.22), 'YXZ'),
        )
        .scale(scaleTemp.setScalar(scale))
        .setPosition(x, 0.12 * amount * Math.sin(t * 1.611), z)
      contact.setMatrixAt(contact.count++, ring)
    }
    publish(contact)
    for (const family of families.values()) {
      if (!family.meshes) prepare(family)
      const meshes = family.meshes
      for (const mesh of meshes) mesh.count = 0
      const proxy = refresh ? family.proxy : null
      if (proxy) proxy.count = 0
      for (const item of family.items) {
        const e = item.matrix.elements
        const dx = c.x - e[12],
          dy = c.y - e[13],
          dz = c.z - e[14]
        const d2 = dx * dx + dy * dy + dz * dz
        if (proxy && d2 < 2480 ** 2) proxy.setMatrixAt(proxy.count++, item.matrix)
        if (d2 > item.far * item.far) continue
        check.copy(family.bounds).applyMatrix4(item.matrix)
        check.radius += 2.5
        let level = d2 < (item.near * detail) ** 2 ? 0 : d2 < (item.mid * detail) ** 2 ? 1 : 2
        if (!frustum.intersectsSphere(check)) {
          if (!quality.mirror) continue
          check.center.y *= -1
          if (!frustum.intersectsSphere(check)) continue
          level = Math.max(1, level)
        }
        const mesh = meshes[level]
        mesh.setMatrixAt(mesh.count, item.matrix)
        mesh.setColorAt(mesh.count, item.paint)
        mesh.count++
      }
      for (const mesh of meshes) publish(mesh)
      if (proxy) proxy.instanceMatrix.needsUpdate = true
    }
  }
  const orient = new T.Euler(),
    scaleTemp = new T.Vector3()
  function initialize() {
    for (const family of families.values()) if (!family.meshes) prepare(family)
  }
  return { add, update, mat, kit, families, vessel, initialize }
}
