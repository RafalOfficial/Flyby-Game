import * as T from 'three'
import { uniform } from './atmosphere.js'

// The flame is integrated along the eye ray through a small local volume.
// A view along the turbine axis sees the glowing throat, a side view sees a
// tapered train of shock cells. Work is confined to the two nozzle bounds.
const flame = `
uniform float throttle,clockTime,extent;
varying vec3 pos,eye;
void main(){
  vec3 ray=normalize(pos-eye);
  vec3 box=vec3(.76,.76,extent*.5);
  vec3 center=vec3(0.,0.,box.z);
  vec3 inv=1./(ray+vec3(.000001));
  vec3 t0=(center-box-pos)*inv,t1=(center+box-pos)*inv;
  vec3 farSide=max(t0,t1);
  float len=max(0.,min(min(farSide.x,farSide.y),farSide.z));
  float dt=len/14.;
  float thrust=smoothstep(.35,.99,throttle);
  float seed=fract(sin(dot(floor(gl_FragCoord.xy),vec2(16.177,14.409)))*147.67);
  float phase=clockTime*37.;
  vec3 col=vec3(0.);
  for(int i=0;i<14;i++){
    vec3 p=pos+ray*dt*(float(i)+seed);
    float z=clamp(p.z/extent,0.,1.);
    float a=atan(p.y,p.x+.00001);
    float wave=.044*sin(a*7.+phase-21.*p.z)+.031*sin(a*11.-phase*1.72+25.*p.z);
    float ripple=cos(7.7*p.z+.23*sin(phase*.74));
    float r=length(p.xy)/(.519-.208*z+.031*ripple+wave*(.31+z));
    float shell=1.-smoothstep(.64,1.08,r);
    float glow=exp(-2.44*r*r);
    float cell=exp(-19.*pow(abs(r-.34*abs(cos(p.z*3.85+.063*sin(phase)))),2.));
    float sparks=.74+.26*sin(12.*a+sin(phase)+13.*p.z);
    vec3 gas=mix(vec3(1.,.32,.08),vec3(.33,.31,1.),smoothstep(.0,.57,z));
    gas*=shell*(.39+.32*sparks);
    gas+=glow*vec3(.93,.42,.13);
    gas+=cell*thrust*vec3(.69,.85,1.17);
    col+=gas*dt*(1.-smoothstep(.04,1.,z));
  }
  float intensity=(.092+.765*thrust)*mix(1.,.37,abs(ray.z));
  gl_FragColor=vec4(col*intensity,1.);
}`
const hotCore = `
uniform float throttle,clockTime;
varying vec2 coords;
void main(){
  float r=length(coords), a=atan(coords.y,coords.x+.0001);
  if(r>1.) discard;
  float t=clockTime;
  float fine=sin(24.*a+2.6*r+.481*sin(19.*t-12.*r));
  float noise=.53+.24*fine+.23*sin(17.*a+9.*r-26.*t);
  float rings=pow(.5+.5*cos(r*24.1-1.11),3.);
  float heat=(.36+.84*throttle)*(.48+noise*.32+.31*rings);
  float focus=exp(-6.*r*r)*smoothstep(.62,1.,throttle);
  vec3 color=mix(vec3(.44,.037,.008),vec3(1.42,.571,.093),heat)+focus*vec3(.24,.51,.63);
  color*=smoothstep(.06,.32,r)+focus+.095;
  color+=vec3(1.,.5,.17)*exp(-180.*pow(abs(r-.814),2.))*(.36+throttle);
  gl_FragColor=vec4(color*(1.-smoothstep(.9,1.,r)),1.);
}`

export function jetExhaust(scene) {
  const group = new T.Group()
  const uniforms = { throttle: uniform(0), clockTime: uniform(0), extent: uniform(1) }
  const hot = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 coords;
      void main(){
        coords=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: hotCore,
  })
  const volume = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms,
    vertexShader: `
      uniform float extent;
      varying vec3 pos,eye;
      void main(){
        pos=vec3(position.xy,(position.z+.5)*extent);
        eye=transpose(mat3(modelViewMatrix))*(-modelViewMatrix[3].xyz);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: flame,
  })
  const bloom = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec2 coords;
      varying float front;
      void main(){
        coords=uv*2.-1.;
        vec4 p=modelViewMatrix[3];
        front=smoothstep(.035,.76,dot(normalize(-p.xyz),modelViewMatrix[2].xyz));
        gl_Position=projectionMatrix*(p+vec4(position.xy,0.,0.));
      }`,
    fragmentShader: `
      varying vec2 coords;
      varying float front;
      uniform float throttle,clockTime;
      void main(){
        float d=length(coords);
        float halo=exp(-d*d*5.)*(1.-smoothstep(.67,1.,d));
        float glare=exp(-18.*abs(coords.y))*pow(max(0.,1.-abs(coords.x)),3.);
        vec3 col=vec3(1.,.254,.041)*halo+vec3(.91,.467,.137)*glare*throttle;
        gl_FragColor=vec4(col,front*(.29+.59*throttle)*(.972+.028*sin(44.*clockTime)));
      }`,
  })
  const face = new T.PlaneGeometry(1.081, 1.081),
    plume = new T.BoxGeometry(1.52, 1.52, 1),
    flare = new T.PlaneGeometry(3.47, 3.47)
  for (const sign of [-1, 1]) {
    for (const [mesh, z] of [
      [new T.Mesh(face, hot), 5.699],
      [new T.Mesh(plume, volume), 6.421],
      [new T.Mesh(flare, bloom), 6.508],
    ]) {
      mesh.position.set(0.953 * sign, -0.056, z)
      mesh.layers.set(3)
      mesh.frustumCulled = false
      mesh.renderOrder = 10
      group.add(mesh)
    }
  }
  group.visible = false
  scene.add(group)
  return (plane, sim, time, active) => {
    group.visible = active
    if (!active) return
    group.position.copy(plane.position)
    group.quaternion.copy(plane.quaternion)
    const power = sim.throttle
    uniforms.throttle.value = power
    uniforms.extent.value = 0.14 + 1.431 * power + 3.68 * power ** 3 + 0.094 * power * Math.sin(time * 34)
    uniforms.clockTime.value = time
  }
}
