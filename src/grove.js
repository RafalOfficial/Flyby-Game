import * as T from 'three'
import { common } from './atmosphere.js'
import { groundShadow, aircraftShadow } from './shadows.js'
import { batch, publish, geometryFor } from './coast.js'
import { leafSurface } from './leaf.js'

export const woodland = ['Oak', 'Carob', 'Cypress', 'Olive', 'Fir', 'Pine', 'Spruce', 'Larch']
const vertex =
  common +
  `
attribute vec4 pigment;
varying vec3 world,hue,n,local;
varying vec4 light;
void main(){
   mat4 object=modelMatrix*instanceMatrix;
   vec3 base=object[3].xyz;
   float tint=instanceColor.r;
   float leaf=1.-step(8.5,pigment.a*255.);
   vec3 p=position;
   local=p;
   float level=clamp(p.y*.099,0.,1.);
   float gust=sin(uClock*1.67+base.x*.314+base.z*.167);
   float rustle=sin(uClock*2.347+dot(p,vec3(3.21,3.54,1.14))+base.x*.735);
   p.xz+=level*level*vec2(.127,.049)*gust+leaf*vec2(.04,.023)*rustle;
   world=(object*vec4(p,1.)).xyz;
   n=normalize(mat3(object)*normal);
   float direct=texture2D(uSunlight,chart(base)).r;
   hue=pigment.rgb;
   if(leaf>.5){
     float autumn=smoothstep(3270.,4900.,-base.z)*(1.-smoothstep(6250.,7770.,-base.z));
     hue*=vec3(.869+.29*tint,.9+.2*tint,1.12-.09*tint);
     hue=mix(hue,hue.g*mix(vec3(1.71,1.33,.51),vec3(1.65,.58,.23),tint),autumn*smoothstep(.18,.73,tint));
     hue*=.819+.296*level;
   }
   light=vec4(leaf*(1.+instanceColor.b),direct,instanceColor.g,length(cameraPosition-base));
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`
const fragment =
  common +
  groundShadow +
  aircraftShadow +
  `
uniform sampler2D uLeaf;
varying vec3 world,hue,n,local;
varying vec4 light;
void main(){
  if(light.z<.997){
    float mask=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(mask>light.z)discard;
  }
  vec3 norm=normalize(n)*(gl_FrontFacing?1.:-1.);
  vec3 base=hue;
  float leaf=min(1.,light.x);
  vec2 st=(local.xz+local.y*vec2(.429,.634));
  vec3 grain=texture2D(uMineral,st*.229).rgb;
  float variation=grain.g-.429;
  float edge=smoothstep(128.,426.,light.w);
  if(leaf>.5){
    vec3 surface=abs(cross(dFdx(local),dFdy(local)));
    vec2 face=surface.x>max(surface.y,surface.z)?local.zy:surface.z>surface.y?local.xy:local.xz;
    vec4 vein=texture2D(uLeaf,face*.228);
    vec4 back=texture2D(uLeaf,st*.165);
    vec2 l=light.x>1.5?vein.ba:vein.rg;
    vec2 b=light.x>1.5?back.ba:back.rg;
    if(light.w<229. && l.g+b.g*.338<.367*(1.-edge))discard;
    float shimmer=clamp((l.r-.327)*1.163+(b.r-.36)*.531+variation*.641,-.667,.55);
    base*=.849+shimmer;
    norm=normalize(norm+vec3(variation*.889,.285+.35*shimmer,shimmer*.722));
    vec3 globe=normalize(local-vec3(0.,4.57,0.));
    norm=normalize(mix(norm,globe,.246+edge*.23));
  }else{
    vec2 fiber=vec2(local.x*1.35+local.z*.797,local.y*.082);
    float bark=texture2D(uMineral,fiber).r;
    base*=clamp(.65+bark*.517+variation*.816,.37,1.23);
  }
  float shade=light.y;
  if(light.w<292.)shade*=.45+.55*shelter(world+norm*.93);
  float soft=dot(norm,uSun)*.5+.5;
  float litCanopy=pow(soft,2.)*.14+.055;
  vec3 color=lit(base,norm,shade)*1.111;
  color+=leaf*(litCanopy*base*uWarm*shade+.103*uShade);
  color*=mix(.681,1.,smoothstep(-.2,3.437,local.y));
  if(light.w<170.)color*=aircraftShade(world);
  gl_FragColor=vec4(atmosphere(incidentLight(color,world),world),1.);
}`

// The same seed controls the colour, the rotation, and the distance of each
// switch. An entire stand should never change its silhouette on the same frame.
export function grove(scene, u, kit, uniforms) {
  const mat = new T.ShaderMaterial({
    uniforms: { ...u, uLeaf: { value: leafSurface() } },
    vertexShader: vertex,
    fragmentShader: fragment,
    side: T.DoubleSide,
  })
  const levels = woodland.map((name) =>
    [0, 1, 2].map((level) => {
      const mesh = batch(scene, geometryFor(kit, name + level), mat, [224, 968, 4950][level], 1)
      mesh.name = name + ' · ' + level
      return mesh
    }),
  )
  const matrix = new T.Matrix4(),
    tint = new T.Color(),
    yaw = new T.Quaternion(),
    root = new T.Vector3(),
    scale = new T.Vector3()
  const Y = new T.Vector3(0, 1, 0),
    a = new T.Vector3(),
    bend = new T.Quaternion()
  const volume = new T.Sphere()
  const axis = new T.Vector3(),
    delta = new T.Vector3()
  let eye, frustum, focus, near, mid, far, fall
  function begin(cam, quality, f, subject) {
    eye = cam.position
    frustum = f
    focus = subject
    near = 30 + quality.detail * 63
    mid = 61 + quality.detail * 204
    far = uniforms.uVolume.value = 128 + quality.detail * 571
    if (focus) {
      axis.set(focus.x - eye.x, focus.y - eye.y, focus.z - eye.z)
      const c = focus.crash
      a.set(c.incoming.z, 0, -c.incoming.x)
      if (a.lengthSq() < 0.001) a.set(0, 0, 1)
      a.normalize()
      const t = Math.max(0, c.time)
      fall = Math.min(1, t / 0.826)
      bend.setFromAxisAngle(
        a,
        fall * (0.427 + fall * 1.081) +
          0.105 * Math.sin(Math.max(0, t - 0.826) * 15) * Math.exp(-5 * Math.abs(t - 0.826)),
      )
    }
    for (const group of levels) for (const mesh of group) mesh.count = 0
  }
  function plant(x, y, z, h, kind, t) {
    const dx = x - eye.x,
      dy = y - eye.y,
      dz = z - eye.z
    const d2 = dx * dx + dy * dy + dz * dz
    const edge = far * (0.857 + 0.143 * t)
    if (d2 >= edge * edge) return
    volume.center.set(x, y + 0.438 * h, z)
    volume.radius = h * 0.703
    if (!frustum.intersectsSphere(volume)) return
    const d = Math.sqrt(d2)
    const size = 0.862 + t * 0.259
    const lvl = d < near * size ? 0 : d < mid * size ? 1 : 2
    const mesh = levels[kind][lvl]
    if (mesh.count >= mesh.instanceMatrix.count) return
    const struck = focus?.crash.hit.tree
    const falling = struck && Math.abs(struck.x - x) + Math.abs(struck.z - z) < 0.12
    let opacity = 1 - T.MathUtils.smoothstep(d, 0.904 * edge, edge)
    if (focus && d < 146 && !falling) {
      delta.set(dx, dy, dz)
      const f = (dx * axis.x + dz * axis.z) / Math.max(1, axis.x ** 2 + axis.z ** 2)
      if (f < 1.17 && axis.y * T.MathUtils.clamp(f, 0, 1) < dy + h * 1.09) {
        const dist = Math.sqrt(dx * dx + dz * dz)
        delta.addScaledVector(axis, -T.MathUtils.clamp(f, 0, 1))
        const s = Math.sqrt(delta.x * delta.x + delta.z * delta.z)
        const side = T.MathUtils.smoothstep(s, 0.364 * h + 1, 0.514 * h + 1.9)
        const lens = T.MathUtils.smoothstep(dist, 0.327 * h + 1.3, 0.52 * h + 2)
        opacity *= Math.min(lens, Math.max(side, T.MathUtils.smoothstep(f, 0.985, 1.128)))
      }
    }
    if (opacity < 0.004) return
    yaw.setFromAxisAngle(Y, 37.623 * t)
    if (falling) yaw.premultiply(bend)
    root.set(x, y, z)
    scale.setScalar(h / 12)
    matrix.compose(root, yaw, scale)
    tint.setRGB(t, opacity, kind >= 4 ? 1 : 0)
    mesh.setMatrixAt(mesh.count, matrix)
    mesh.setColorAt(mesh.count++, tint)
  }
  function gather(tile, size) {
    const dx = tile.x + size / 2 - eye.x,
      dz = tile.z + size / 2 - eye.z
    if (dx * dx + dz * dz > (far + size * 0.712) ** 2) return
    const { tree, species } = tile.geo.attributes
    const a = tree.array,
      b = species.array
    for (let i = 0, k = 0; i < tile.geo.instanceCount; i++, k += 4)
      plant(a[k], a[k + 1], a[k + 2], a[k + 3], b[i * 2], b[i * 2 + 1])
  }
  function finish() {
    for (const group of levels) for (const mesh of group) publish(mesh)
  }
  return { begin, gather, finish }
}
