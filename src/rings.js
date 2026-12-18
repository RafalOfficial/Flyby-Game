import * as T from 'three'
import { gates, total } from './flight.js'
import { uniform } from './atmosphere.js'

const vertex = `
  varying vec2 gateUV;
  void main(){
    gateUV=position.xy;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`
const fragment = `
  uniform float uClock,fade,mode,finish;
  varying vec2 gateUV;
  const float tau=6.28318530718;
  float zone(float a,float b,float x,float aa) {return smoothstep(a-aa,a+aa,x)-smoothstep(b-aa,b+aa,x);}
  void main(){
    float r=length(gateUV);
    float aa=max(.0004,fwidth(r)*.57);
    float theta=atan(gateUV.y,gateUV.x)/tau+.5;
    float phase=fract(theta*8.+.5);
    float lobe=abs(phase-.5);
    float lit=1.-smoothstep(.405,.442,lobe);
    float bevel=1.-smoothstep(.06,.099,abs(r-1.024));
    float glow=exp(-abs(r-1.025)*13.)*.48;
    float band=zone(.979,1.056,r,aa);
    float core=zone(.973,.996,r,aa);
    float fine=zone(1.088,1.101,r,aa);
    float markers=zone(.911,.948,r,aa)*(1.-smoothstep(.038,.063,lobe));
    float flicker=.84+.16*cos(uClock*2.9);
    vec3 tint=mix(vec3(1.,.53,.022),vec3(.11,.96,.8),finish);
    vec3 bright=mix(vec3(1.,.943,.532),vec3(.852,1.,.956),finish);
    vec3 color=mix(tint,bright,.14+.77*core+.12*lit);
    float alpha=glow*flicker+band*(.63+.32*lit)+core*.67+fine*lit*.79+markers;
    float trail=smoothstep(.954,1.,fract(theta*2.-uClock*.371));
    color+=bright*trail*band*.52;
    color=mix(color,bright,markers+fine);
    if(mode>.5){
      color=mix(bright,vec3(1.),.43);
      alpha=zone(.974,1.033,r,aa)*(.6+.35*lit)+glow*.23;
    }
    if(mode>1.5){
      color=vec3(.72,1.,.887);
      alpha=(band+glow)*.85;
    }
    if(alpha<.005)discard;
    gl_FragColor=vec4(color,clamp(alpha*fade,0.,1.));
  }`

export function rings(scene, u) {
  const geo = new T.PlaneGeometry(2.94, 2.94)
  const list = []
  for (let i = 0; i < 4; i++) {
    const mat = new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uClock: u.uClock, fade: uniform(1), mode: uniform(0), finish: uniform(0) },
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    })
    const mesh = new T.Mesh(geo, mat)
    mesh.renderOrder = 10 - i
    list.push(mesh)
    mesh.layers.set(1)
    scene.add(mesh)
  }
  let flash = 0,
    passed = -1
  const forward = new T.Vector3(0, 0, 1)
  const normal = new T.Vector3()
  function update(sim, dt, visible) {
    if (passed !== sim.index) {
      flash = passed === sim.index - 1 && sim.index > 0 ? 1 : 0
      passed = sim.index
    }
    flash = Math.max(0, flash - dt * 1.6)
    for (let i = 0; i < list.length; i++) {
      const n = sim.index + i
      const mesh = list[i]
      const g = gates[n]
      mesh.visible = !!(visible && !sim.free && g && n > 0 && (i !== 0 || flash > 0))
      if (!mesh.visible) continue
      const radius = g.radius * (i === 0 ? 1 + (1 - flash) * 0.58 : 1)
      mesh.scale.setScalar(radius)
      mesh.position.set(g.x, g.y, g.z)
      mesh.quaternion.setFromUnitVectors(forward, normal.set(g.nx, g.ny, g.nz))
      const uniforms = mesh.material.uniforms
      uniforms.mode.value = i === 0 ? 2 : i === 1 ? 0 : 1
      uniforms.fade.value = i === 0 ? flash : i === 1 ? 1 : i === 2 ? 0.71 : 0.38
      uniforms.finish.value = n === total ? 1 : 0
    }
  }
  return update
}
