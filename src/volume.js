import * as T from 'three'
import { random } from './forest.js'
import { clamp } from './math.js'
import { floorAt } from './damage.js'
import { slowMotion } from './crash.js'

// Four periodic scales in one trilinear sample. Bake once, without an asset
// fetch or a per-frame noise pass. The advected field is shared by the
// expanding flash, the moving fuel fire, its smoke and the water plume.
export function turbulence(N = 64) {
  const next = random(914177)
  const data = new Uint8Array(N ** 3 * 4)
  for (let oct = 0; oct < 4; oct++) {
    const count = 4 << oct
    const seeds = Uint8Array.from({ length: count ** 3 }, () => next() * 256)
    const cells = Array.from({ length: N }, (_, i) => {
      const x = (i * count) / N
      const a = Math.floor(x)
      const t = x - a
      return { a, b: (a + 1) % count, f: t * t * (3 - 2 * t) }
    })
    let ptr = oct
    for (const z of cells)
      for (const y of cells) {
        const a = (z.a * count + y.a) * count
        const b = (z.a * count + y.b) * count
        const c = (z.b * count + y.a) * count
        const d = (z.b * count + y.b) * count
        const s00 = (1 - z.f) * (1 - y.f),
          s10 = (1 - z.f) * y.f,
          s01 = z.f * (1 - y.f),
          s11 = z.f * y.f
        for (const x of cells) {
          const l = seeds[a + x.a] * s00 + seeds[b + x.a] * s10 + seeds[c + x.a] * s01 + seeds[d + x.a] * s11
          const h = seeds[a + x.b] * s00 + seeds[b + x.b] * s10 + seeds[c + x.b] * s01 + seeds[d + x.b] * s11
          data[ptr] = Math.round(l + x.f * (h - l))
          ptr += 4
        }
      }
  }
  const tex = new T.Data3DTexture(data, N, N, N)
  tex.format = T.RGBAFormat
  tex.type = T.UnsignedByteType
  tex.wrapR = tex.wrapT = tex.wrapS = T.RepeatWrapping
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

const vertex = `
  varying vec2 screen;
  void main(){
    screen=position.xy*.5+.5;
    gl_Position=vec4(position.xy,0.,1.);
  }`
const medium = `
 precision highp sampler3D;
 uniform sampler3D uField;
 uniform sampler2D uDepth;
 uniform vec3 uEye,uSource,uWind,uLight;
 uniform mat3 uLocal;
 uniform mat4 uLens,uWorld;
 uniform vec4 uEvent;
 uniform float uSamples,uPhase;
 varying vec2 screen;

 float jitter(){
   return fract(52.982117*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 }
 vec3 radiance(float h){
   vec3 c=mix(vec3(.096,.048,.041),vec3(.764,.113,.013),smoothstep(.0,.244,h));
   c=mix(c,vec3(1.442,.383,.017),smoothstep(.167,.527,h));
   c=mix(c,vec3(1.845,.982,.244),smoothstep(.467,.827,h));
   return mix(c,vec3(2.07,1.744,1.103),smoothstep(.781,1.09,h));
 }
 void main(){
   vec2 xy=screen*2.-1.;
   float depth=texture2D(uDepth,screen).x;
   vec4 endPos=uLens*vec4(xy,depth*2.-1.,1.);
   float limit=length(endPos.xyz)/max(.000001,endPos.w);
   vec3 view=normalize(mat3(uWorld)*endPos.xyz);
   vec3 origin=uLocal*(uEye-uSource);
   vec3 ray=uLocal*view;
   float a=dot(ray,ray);
   float b=dot(origin,ray);
   float d=b*b-a*(dot(origin,origin)-1.37);
   if(d<0.)discard;
   float lo=max(.018,(-b-sqrt(d))/a);
   float hi=min(limit,(-b+sqrt(d))/a);
   if(hi-lo<.005)discard;
   float style=uEvent.x;
   float age=uEvent.y;
   float opacity=uEvent.z;
   float fuel=uEvent.w;
   bool flash=style<.5;
   bool torch=style>.5&&style<1.5;
   bool water=style>2.5;
   float speed=flash?.31:torch?.67:water?.246:.227;
   float dt=(hi-lo)/uSamples;
   float t=lo+dt*jitter();
   vec3 total=vec3(0.);
   float through=1.;
   vec3 drift=vec3(.054,-speed,.035)*age;
   vec3 seed=vec3(.173,.337,.711)*uPhase;
   for(int i=0;i<56;i++){
     if(t>hi||through<.017)break;
     vec3 p=origin+t*ray;
     float height=clamp(p.y*.5+.5,0.,1.);
     // Buoyancy rolls the front outwards. A high-speed release stretches it
     // downwind. All samples stay anchored in the aircraft's world frame.
     vec3 q=p;
     q.xz+=uWind.xz*(.41-height*height)*.417;
     q.y-=uWind.y*q.x*.257;
     vec3 base=q*vec3(.636,torch?.362:.585,.579)+drift+seed;
     vec4 coarse=texture(uField,base);
     vec3 roll=(coarse.rbg-.5)*vec3(.539,.537,.588);
     vec4 curl=texture(uField,base*1.806+roll*.726+drift*.292);
     float n=dot(coarse,vec4(.451,.346,.156,.047))-.5;
     float f=dot(curl,vec4(.481,.247,.199,.073))-.5;
     float turbulence=abs(n)*.571+abs(f)*.594;
     vec3 plume=q+roll*.581;
     float dist=length(plume);
     float density=.665-dist+n*.634+f*.473+turbulence*.558;
     if(style>1.5&&style<2.5){
       density+=sin(q.y*16.+n*7.+age*2.7)*.148+height*.432-.223;
       density+=f*.427+n*.268;
     }
     if(torch){
       float column=length(plume.xz)*(.851+height*.492);
       density=.839-column-.544*height*height+n*.472+f*.626;
       density=min(density,.842-abs(q.y)+n*.314+f*.531);
     }
     if(water){
       float r=length(plume.xz);
       float lip=.266+height*.548;
       float curtain=.268-abs(lip-r)-height*.18;
       float core=.559-r-height*.404;
       density=max(curtain,core)-max(0.,q.y-.177)*.423+(n+f)*.483;
       density=min(density,.88-abs(q.y)+f*.336);
     }
     t+=dt;
     if(density<-.038)continue;
     vec4 fine=texture(uField,base*4.227+curl.rgb*.16+drift*.317);
     float micro=dot(fine,vec4(.482,.296,.166,.056))-.5;
     density+=micro*(water?.297:.194);
     float mask=smoothstep(-.037,.214,density);
     if(mask<.004)continue;
     vec3 offset=normalize(plume+vec3(.001))*vec3(.69,.85,.69);
     float diffuse=clamp(.454+.438*dot(offset,uLight)+.634*(f-n)+micro*.524,.0,1.);
     float shell=1.-smoothstep(.11,.493,density);
     float cap=texture(uField,base+.102*uLight+roll*.27).g;
     float self=clamp(.467+(cap-.473)*1.32+micro*.621+f*.226,0.,1.);
     vec3 soot=mix(vec3(.045,.044,.048),vec3(.419,.411,.394),
       (diffuse*diffuse*.762+.238*self)*(.616+.486*shell));
     soot*=.92+.511*height;
     float temperature;
     if(torch){
       temperature=fuel*(1.231-height*1.516+1.09*f+.993*n+.643*micro
             +.168*sin(age*14.+q.z*6.)-.277*length(q.xz));
     }else{
       temperature=fuel-(.371+.476*height)*dist+.791*n+.827*f+.642*micro
         -.337*shell+.041+(self-.47)*.682;
     }
     vec3 source;
     if(water){
       source=mix(vec3(.369,.594,.649),vec3(1.117,1.149,1.148),diffuse*.717+.151+height*.262);
     }else{
       float heat=smoothstep(.058,.287,temperature);
       source=mix(soot,radiance(temperature),heat);
       source+=vec3(.236,.044,.006)*smoothstep(.16,1.01,fuel)*shell*(1.-heat);
     }
     float extinction=mask*(.46+smoothstep(.01,.371,density)*.876);
     float absorb=1.-exp(-extinction*dt*opacity);
     total+=source*absorb*through;
     through*=1.-absorb;
   }
   gl_FragColor=vec4(total*.471,1.-through);
 }`

const composite = `
  uniform sampler2D uView,uHeat,uDepth;
  uniform vec2 uDelta;
  uniform float uTime,uFlash;
  varying vec2 screen;
  void main(){
    vec4 core=texture2D(uHeat,screen);
    vec4 bloom=vec4(0.);
    for(int j=0;j<8;j++){
       float t=float(j)*.785398;
       vec2 p=vec2(cos(t),sin(t))*uDelta;
       bloom+=texture2D(uHeat,screen+p*4.)*.079;
       bloom+=texture2D(uHeat,screen+p*12.)*.046;
    }
    float hot=max(0.,bloom.r-bloom.b);
    vec2 wobble=vec2(sin(screen.y*248.+uTime*19.),cos(screen.x*182.+uTime*17.));
    vec3 surface=texture2D(uView,screen+hot*uDelta*wobble*2.7).rgb;
    vec3 radiant=core.rgb*(1./.471);
    float knee=smoothstep(.72,1.66,max(radiant.g,radiant.b));
    vec3 light=mix(radiant,radiant*.681+.227*core.a,knee);
    vec3 color=surface*(1.-core.a)+light+vec3(.497,.161,.037)*hot;
    color+=uFlash*vec3(.152,.091,.027)*(.316+.684*bloom.r);
    gl_FragColor=vec4(color,1.);
    gl_FragDepth=texture2D(uDepth,screen).x;
  }`
function plane(mat) {
  const scene = new T.Scene()
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
  quad.frustumCulled = false
  scene.add(quad)
  return scene
}

const vector = () => new T.Vector3()
const field = (value) => ({ value })
const smooth = (a, b, t) => T.MathUtils.smoothstep(t, a, b)
function history(out, c, seconds) {
  const k = clamp((seconds * 120) / slowMotion, 0, c.plume.length - 1)
  const i = Math.floor(k)
  return out.copy(c.plume[i]).lerp(c.plume[Math.min(i + 1, c.plume.length - 1)], k - i)
}
// A depth-limited integration pass only runs during the cinematic. Render the
// expensive volume at a separate resolution, then restore full scene depth for
// hot fragments, dust and droplets in front of it.
export function impactVolume(u) {
  const buffer = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType) })
  const mediumTarget = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const depth = field(buffer.depthTexture)
  const controls = {
    uField: field(turbulence()),
    uDepth: depth,
    uEye: field(vector()),
    uSource: field(vector()),
    uWind: field(vector()),
    uLight: u.uSun,
    uLocal: field(new T.Matrix3()),
    uLens: field(new T.Matrix4()),
    uWorld: field(new T.Matrix4()),
    uEvent: field(new T.Vector4()),
    uSamples: field(36),
    uPhase: field(0),
  }
  const shader = new T.ShaderMaterial({
    uniforms: controls,
    vertexShader: vertex,
    fragmentShader: medium,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  })
  const pass = plane(shader)
  const blend = {
    uView: field(buffer.texture),
    uDepth: depth,
    uHeat: field(mediumTarget.texture),
    uDelta: field(new T.Vector2()),
    uTime: field(0),
    uFlash: field(0),
  }
  const output = plane(
    new T.ShaderMaterial({
      uniforms: blend,
      vertexShader: vertex,
      fragmentShader: composite,
      depthFunc: T.AlwaysDepth,
    }),
  )
  const pool = Array.from({ length: 7 }, () => ({
    source: vector(),
    inverse: new T.Matrix3(),
    wind: vector(),
    event: new T.Vector4(),
    phase: 0,
    depth: 0,
  }))
  const draw = []
  const a = vector(),
    b = vector(),
    root = vector(),
    wind = vector(),
    rise = vector(),
    U = vector(),
    V = vector(),
    W = vector()
  const oldColor = new T.Color()
  function prepare(engine, cam, world, air) {
    // Three builds a second shader variant for linear render targets. Compile
    // those variants now, before the first shot switches away from the canvas.
    const previous = engine.getRenderTarget()
    const screen = engine.compileAsync(output, cam)
    engine.initTexture(controls.uField.value)
    engine.setRenderTarget(buffer)
    try {
      return Promise.all([
        screen,
        engine.compileAsync(pass, cam),
        engine.compileAsync(world, cam),
        engine.compileAsync(air, cam),
      ])
    } finally {
      engine.setRenderTarget(previous)
    }
  }
  function before(engine, cam, sim, quality) {
    const c = sim.crash
    draw.length = 0
    if (!c?.struck || (!c.response.fire && !c.water)) return false
    const age = c.time
    const r = c.response
    const scale = 0.57 + c.energy * 0.577
    const time = age - r.ignite
    blend.uFlash.value = 0
    function add(style, center, sizeX, sizeY, sizeZ, opacity, fuel, t, phase, dir = null, tilt = null) {
      if (opacity < 0.028 || Math.min(sizeX, sizeY, sizeZ) < 0.02 || draw.length >= pool.length) return
      const row = pool[draw.length]
      row.source.copy(center)
      row.depth = cam.position.distanceToSquared(center)
      row.event.set(style, t, opacity, fuel)
      row.phase = phase
      row.wind.set(0, 0, 0)
      if (dir) row.wind.copy(dir)
      if (tilt) {
        V.copy(tilt).normalize()
        U.set(0, 0, 1).cross(V)
        if (U.lengthSq() < 0.0001) U.set(1, 0, 0)
        U.normalize()
        W.crossVectors(U, V)
      } else {
        U.set(1, 0, 0)
        V.set(0, 1, 0)
        W.set(0, 0, 1)
      }
      row.inverse.set(
        U.x / sizeX,
        U.y / sizeX,
        U.z / sizeX,
        V.x / sizeY,
        V.y / sizeY,
        V.z / sizeY,
        W.x / sizeZ,
        W.y / sizeZ,
        W.z / sizeZ,
      )
      draw.push(row)
    }
    const noise = (c.start.x * 0.1738 + c.start.z * 0.3913) % 5.41
    if (c.water) {
      const seconds = c.secondary?.water ? age - c.secondary.time : age
      const point = c.secondary?.water ? c.secondary.point : c.hit.point
      const h =
        (0.34 + 5.33 * (1 - Math.exp(-seconds * 6.66))) * (1 - 0.968 * smooth(0.46, 2.14, seconds)) * scale
      const rad = (0.38 + 5.37 * (1 - Math.exp(-seconds * 5.4)) + seconds * 0.79) * scale
      root.copy(point)
      root.y = 0.128 + h * 0.53
      wind.set(c.incoming.x, 0, c.incoming.z).normalize()
      root.addScaledVector(wind, Math.min(4.96, seconds * 3.13))
      add(3, root, rad, h, rad, 1.66 * (1 - smooth(0.53, 1.84, seconds)), 0, seconds, noise, wind)
      root.lerp(sim, 0.368)
      root.y = h * 0.914
      add(
        3,
        root,
        rad * 0.462,
        h * 1.117,
        rad * 0.581,
        0.948 * (1 - smooth(0.347, 1.34, seconds)),
        0,
        seconds,
        noise + 0.695,
      )
    }
    if (r.fire && time >= 0) {
      const end = c.secondary?.water ? Math.max(0, age - c.secondary.time) : 0
      const quenched = 1 - smooth(0, 0.61, end)
      const shock = 1 - Math.exp(-time * 7.6)
      const rad = (0.379 + 5.75 * shock + time * 1.431) * scale
      wind.copy(c.incoming).setY(0).normalize()
      history(a, c, Math.min(age, r.ignite + 0.079))
      root.copy(c.hit.point).lerp(a, 0.606 * shock)
      root.y += 0.173 + rad * 0.293 + time * 2.761
      root.addScaledVector(c.normal, scale * (0.29 + shock * 0.378))
      root.addScaledVector(wind, Math.min(time, 0.94) * (r.surface === 'rigid' ? -1.31 : 2.86))
      const opacity = 1.433 * (1 - smooth(0.841, 2.624, time)) * quenched
      const temp = 1.09 - 0.82 * smooth(0.013, 0.941, time) - 0.168 * time
      add(0, root, rad, rad * 0.898, rad * 1.065, opacity, temp, time, noise, wind)
      blend.uFlash.value = (1 - smooth(0.034, 0.371, time)) * quenched
      if (time > 0.179 && time < 1.628) {
        const dt = time - 0.179
        const reach = (0.39 + 3.696 * (1 - Math.exp(-dt * 5.79))) * scale
        const p = history(b, c, r.ignite + 0.178)
        p.x += scale * c.side * 1.35
        p.y += reach * 0.24 + dt * 1.79
        add(
          0,
          p,
          reach,
          reach * 1.126,
          reach * 0.861,
          1.1 * (1 - smooth(0.421, 1.406, dt)) * quenched,
          0.965 - 1.117 * smooth(0.013, 0.873, dt),
          dt,
          noise + 3.772,
        )
      }

      if (!c.water) {
        const lift = smooth(0, 0.248, time)
        root
          .set(r.side * 0.687, 0, r.local.z * 0.29)
          .applyQuaternion(c.rotation)
          .add(sim)
        root.y = Math.max(root.y, floorAt(sim, root.x, root.z) + 0.336)
        const flicker = 0.947 + 0.073 * Math.sin(16 * time) + 0.021 * Math.sin(29.4 * time)
        const h = lift * scale * flicker * 2.568
        wind.copy(c.v).multiplyScalar(-0.036).clampLength(0, 1.741)
        wind.x += 0.39
        wind.y = 0
        root.y += h * 0.413
        add(
          1,
          root,
          scale * 1.98,
          h,
          scale * 2.124,
          2.77 * lift,
          0.92 + flicker * 0.131,
          time,
          noise + 1.411,
          wind,
        )
        if (time > 0.287) {
          const trail = Math.min(1.528, time - 0.173)
          history(a, c, age - 0.134)
          history(b, c, age - trail)
          a.y += 0.683
          b.y += trail * 5.391 + 1.869
          b.x += trail * 2.349
          rise.subVectors(b, a)
          const length = rise.length()
          root.lerpVectors(a, b, 0.537)
          const width = scale * (1.824 + Math.min(1.3, trail) * 1.762)
          add(
            2,
            root,
            width,
            length * 0.732 + width * 0.201,
            width * 1.114,
            0.596 * smooth(0.28, 0.681, time),
            -0.373,
            time,
            noise + 2.449,
            null,
            rise,
          )
          b.x += 0.926
          b.y += 0.689
          const curl = width * 0.895
          add(2, b, curl, curl * 0.959, curl, 0.571 * smooth(0.412, 0.997, time), -0.267, time, noise + 4.192)
        }
        if (c.secondary && !c.secondary.water) {
          const dt = age - c.secondary.time
          const radius = (0.073 + 2.596 * (1 - Math.exp(-7.281 * dt))) * scale
          a.copy(c.secondary.point)
          a.y += 0.248 + dt * 1.839
          add(
            0,
            a,
            radius,
            radius * 0.963,
            radius,
            1.127 * (1 - smooth(0.261, 1.162, dt)),
            1.078 - 1.228 * smooth(0, 0.742, dt),
            dt,
            noise + 1.33,
          )
        }
      }
    }
    if (!draw.length) return false
    const width = engine.domElement.width,
      height = engine.domElement.height
    const ratio = Math.min(0.457 * quality.detail + 0.047, 1118 / Math.max(width, height))
    buffer.setSize(width, height)
    mediumTarget.setSize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)))
    blend.uDelta.value.set(1 / mediumTarget.width, 1 / mediumTarget.height)
    blend.uTime.value = age
    depth.value = buffer.depthTexture
    controls.uSamples.value = Math.min(56, Math.round(11 + quality.detail * 32))
    controls.uLens.value.copy(cam.projectionMatrixInverse)
    controls.uWorld.value.copy(cam.matrixWorld)
    controls.uEye.value.copy(cam.position)
    engine.setRenderTarget(buffer)
    return true
  }
  function finish(engine, cam) {
    const alpha = engine.getClearAlpha()
    engine.getClearColor(oldColor)
    engine.setRenderTarget(mediumTarget)
    engine.setClearColor(0, 0)
    engine.clear(true, false, false)
    draw.sort((a, b) => b.depth - a.depth)
    for (const row of draw) {
      controls.uLocal.value.copy(row.inverse)
      controls.uSource.value.copy(row.source)
      controls.uWind.value.copy(row.wind)
      controls.uEvent.value.copy(row.event)
      controls.uPhase.value = row.phase
      shader.uniformsNeedUpdate = true
      engine.render(pass, cam)
    }
    engine.setClearColor(oldColor, alpha)
    engine.setRenderTarget(null)
    engine.render(output, cam)
  }
  return { prepare, before, finish }
}
