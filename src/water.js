import * as T from 'three'
import { common, uniform } from './atmosphere.js'
import { groundShadow, aircraftShadow } from './shadows.js'

const fragment =
  common +
  groundShadow +
  aircraftShadow +
  `
uniform sampler2D uDepth, uMirror;
uniform vec4 uFloat;
uniform bool uReflect;
varying vec3 world;
varying vec4 proj;
void main(){
  vec3 ray=world-cameraPosition;
  float dist=length(ray);
  vec3 eye=-ray/dist;
  vec2 p=world.xz;
  float t=uClock;
  vec3 a=texture2D(uSwell,p*.0083+vec2(.0043,.009)*t).xyz-.5;
  vec3 b=texture2D(uSwell,(p.yx*vec2(-1.,1.))*.00383+vec2(.0093,.0033)*t).xyz-.5;
  vec3 c=texture2D(uSwell,p*.0351-vec2(.008,.025)*t).xyz-.5;
  vec3 swell=texture2D(uMineral,p*.000899+vec2(.00033,.00051)*t).rgb;
  vec2 ripple=a.xy*.16+b.yx*.121+c.xy*.112;
  vec3 n=normalize(vec3(ripple.x,1.,ripple.y));
  float depth=(texture2D(uDepth,chart(world)).r*255.-128.)*.25;
  float shore=clamp(1.-smoothstep(.0,24.,depth+8.*(swell.r-.5)+2.*b.z),0.,1.);
  vec3 ocean=mix(vec3(.018,.206,.318),vec3(.014,.484,.557),.23+.72*swell.b+.22*b.z);
  ocean=mix(ocean,vec3(.102,.763,.719),shore);
  ocean=mix(ocean,vec3(.597,.831,.748),1.-smoothstep(-2.,6.,depth+2.*a.z));
  vec3 reflected=reflect(-eye,n);
  float fr=pow(1.-clamp(dot(n,eye),0.,1.),3.8);
  vec3 mirror=skyLight(reflected);
  if(uReflect) {
    vec2 uv=proj.xy/proj.w*.5+.5;
    float weight=smoothstep(.0,.067,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
    vec2 bend=ripple*vec2(.113,.392)+vec2(.004*a.z,.003*b.z);
    mirror=mix(mirror,texture2D(uMirror,clamp(uv+bend,vec2(.001),vec2(.999))).rgb,weight);
  }
  float sh=texture2D(uSunlight,chart(world)).r*shelter(world);
  ocean*=mix(uShade*.86,uWarm*.94+vec3(.0,.074,.135),sh);
  vec3 color=mix(ocean,mirror,.136+fr*.86);
  float lint=.612*a.z+.54*b.z+.31*c.z;
  float front=.5+.5*sin(depth*1.72+t*1.73+b.z*4.4+a.z*2.);
  float foam=1.-smoothstep(.04,1.76,depth+lint*2.7+.51*sin(t+world.x*.31));
  if(uBlast.w>=0.&&uBurn.w<0.){
    float age=uBlast.w;
    float d=distance(p,uBlast.xz)+.717*lint;
    float radius=1.38+10.38*sqrt(age);
    float wake=d-radius;
    float wave=.5+.5*cos(wake*5.31);
    float ring=(1.-smoothstep(.0,1.74,abs(wake)))*(.33+.61*wave);
    float inner=(1.-smoothstep(.0,radius,d))*(.572+.45*wave);
    foam+=(ring+inner)*(.97+lint*2.1)*max(0.,1.-age*.247);
  }
  foam+=smoothstep(.65,.978,front+lint)*.61*(1.-smoothstep(1.,6.5,depth));
  foam+=smoothstep(.325,.557,lint)*.53;
  if(uFloat.w>.01){
    // Diverging trails of disturbed water behind the two pontoons.
    vec2 delta=p-uFloat.xy;
    vec2 along=vec2(-sin(uFloat.z),cos(uFloat.z));
    float aft=dot(delta,along);
    float across=abs(dot(delta,vec2(along.y,-along.x)));
    float age=max(0.,aft+1.55);
    float reach=4.+uFloat.w*82.;
    float band=age*.127;
    float edge=abs(abs(across-1.622)-band+.45*a.z+.32*c.z);
    float spray=1.-smoothstep(.09,.65+age*.042,edge);
    float trail=(1.-smoothstep(.15,.83+age*.03,abs(across-1.622)))*.54;
    float fade=smoothstep(-1.6,.41,aft)*(1.-smoothstep(3.,reach,age));
    foam+=(spray+trail)*fade*uFloat.w*(.896+lint*2.5+.93*c.z);
  }
  color=mix(color,vec3(.931,.98,.955)*(.55+.45*sh),clamp(foam,0.,1.));
  float spec=max(dot(reflected,uSun),0.);
  color+=uWarm*(pow(spec,41.)*.28+pow(spec,604.)*2.18)*sh;
  color+=max(0.,dot(n,normalize(vec3(.86,.06,.42)))-.15)*vec3(.86,.87,.94);
  gl_FragColor=vec4(atmosphere(color*aircraftShade(world),world),1.);
}`

export function sea(scene, u) {
  const mirror = new T.WebGLRenderTarget(640, 360, { depthBuffer: true })
  const cam = new T.PerspectiveCamera()
  const proj = new T.Matrix4()
  const mat = new T.ShaderMaterial({
    uniforms: {
      ...u,
      uMirror: uniform(mirror.texture),
      uReflect: uniform(true),
      uProjection: uniform(proj),
      uFloat: uniform(new T.Vector4()),
    },
    vertexShader: `
      uniform mat4 uProjection;
      varying vec3 world;
      varying vec4 proj;
      void main(){
        world=vec3(position.x+cameraPosition.x,0.,position.y+cameraPosition.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        proj=uProjection*vec4(world,1.);
      }
    `,
    fragmentShader: fragment,
    side: T.DoubleSide,
  })
  const surface = new T.Mesh(new T.PlaneGeometry(30500, 30500), mat)
  surface.frustumCulled = false
  surface.renderOrder = -5
  scene.add(surface)
  let frame = 0
  const forward = new T.Vector3(),
    up = new T.Vector3()
  function update(renderer, camera, quality, sim, refresh = false) {
    const power = sim.onGround && sim.plane.id === 'marlin' ? Math.min(sim.speed / 18, 1) : 0
    mat.uniforms.uFloat.value.set(sim.x, sim.z, sim.yaw, power)
    mat.uniforms.uReflect.value = !!quality.mirror
    if (!quality.mirror) return
    if (!refresh && frame++ % quality.interval !== 0) return
    camera.getWorldDirection(forward)
    const p = camera.position
    cam.position.set(p.x, -p.y, p.z)
    forward.y *= -1
    up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    cam.up.set(up.x, -up.y, up.z)
    cam.lookAt(forward.add(cam.position))
    cam.fov = camera.fov
    cam.near = camera.near
    cam.far = camera.far
    cam.aspect = camera.aspect
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    proj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    mirror.setSize(quality.mirror, Math.max(96, Math.round(quality.mirror / cam.aspect)))
    surface.visible = false
    renderer.setRenderTarget(mirror)
    renderer.render(scene, cam)
    renderer.setRenderTarget(null)
    surface.visible = true
  }
  return { update }
}
