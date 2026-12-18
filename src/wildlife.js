import * as T from 'three'
import { common } from './atmosphere.js'
import { random } from './forest.js'

// Coastal gulls and a few larger birds riding thermals above the passes.
// A single instanced mesh, with the wing hinging at the shoulder and wrist.
export function flock(world, u) {
  const meshData = [],
    colors = []
  function face(color, ...p) {
    for (const vertex of p) {
      meshData.push(...vertex)
      colors.push(color)
    }
  }
  for (const s of [-1, 1]) {
    const crown = [0, 0.091, 0.224],
      breast = [0, -0.106, 0.084],
      nose = [0, 0.023, 0.47],
      tail = [0, 0.039, -0.48]
    const shoulder = [s * 0.103, 0.021, 0.046]
    face(0.95, nose, crown, shoulder)
    face(0.66, nose, shoulder, breast)
    face(0.92, shoulder, crown, tail)
    face(0.7, tail, breast, shoulder)
    face(0.88, [0, 0.03, -0.21], [s * 0.17, 0.026, -0.528], tail)
    const a = [s * 0.044, 0.036, 0.146],
      b = [s * 0.046, 0.016, -0.181],
      c = [s * 0.49, 0.19, 0.207],
      d = [s * 0.48, 0.142, -0.081]
    const e = [s * 0.823, 0.113, 0.087],
      f = [s * 0.87, 0.092, -0.088],
      tip = [s * 1.133, 0.059, -0.142]
    face(0.92, a, b, c)
    face(0.85, b, c, d)
    face(0.81, d, c, e)
    face(0.69, d, e, f)
    face(0.23, e, f, tip)
  }
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(meshData, 3))
  geo.setAttribute('plume', new T.Float32BufferAttribute(colors, 1))
  const rng = random(2473)
  const centers = [],
    params = []
  for (const [x, n, y, count, r] of [
    [-151, 489, 76, 11, 71],
    [263, 888, 100, 6, 103],
    [-106, 1606, 38, 12, 83],
    [-394, 2523, 46, 8, 105],
    [40, 5804, 181, 4, 91],
    [640, 7381, 624, 3, 68],
    [-1290, 9400, 1325, 3, 75],
    [-1810, 12113, 612, 3, 57],
    [596, 13942, 47, 7, 82],
    [-483, 15113, 59, 12, 104],
    [-225, 16025, 37, 8, 95],
    [972, 16666, 74, 7, 89],
    [1413, 17652, 63, 5, 96],
    [342, 18056, 28, 8, 90],
    [-611, 18800, 54, 10, 71],
    [-1283, 20000, 39, 7, 73],
  ]) {
    const high = y > 150
    const direction = rng() > 0.5 ? 1 : -1
    for (let i = 0; i < count; i++) {
      centers.push(x + rng() * 22 - 11, y + 17 * rng() - 6, -n + rng() * 22 - 11, high ? 1 : 0)
      params.push(
        (0.74 + 0.32 * rng()) * r,
        direction * (0.112 + 0.026 * rng()),
        rng() * 6.28,
        (0.87 + rng() * 0.19) * (high ? 1.57 : 1),
      )
    }
  }
  geo.setAttribute('center', new T.InstancedBufferAttribute(new Float32Array(centers), 4))
  geo.setAttribute('orbit', new T.InstancedBufferAttribute(new Float32Array(params), 4))
  geo.instanceCount = params.length / 4
  const mat = new T.ShaderMaterial({
    uniforms: u,
    side: T.DoubleSide,
    vertexShader:
      common +
      `
    attribute float plume;
    attribute vec4 center,orbit;
    varying vec3 colorValue;
    void main(){
      float dist=length(center.xyz-cameraPosition);
      if(dist>886.){gl_Position=vec4(0.,2.,0.,1.);return;}
      float phase=orbit.z+uClock*orbit.y;
      vec2 side=vec2(cos(phase),sin(phase));
      vec2 ahead=vec2(-side.y,side.x)*sign(orbit.y);
      vec3 pos=center.xyz;
      pos.xz+=side*orbit.x;
      pos.y+=7.8*sin(phase*1.51);
      vec3 local=position;
      float wing=max(0.,abs(local.x)-.073);
      float rate=13.27+orbit.z*.431;
      float beat=uClock*rate+orbit.z-wing*.82;
      float flap=sin(beat)*.47*smoothstep(-.4,.51,sin(uClock*1.071+orbit.z))*mix(1.,.26,center.w);
      local.y+=wing*flap+local.x*.227;
      local.x*=1.-flap*flap*.44;
      local*=orbit.w*(1.-smoothstep(635.,880.,dist));
      pos.xz+=ahead*local.z+side*local.x;
      pos.y+=local.y;
      vec3 tone=mix(vec3(plume),vec3(.183,.115,.071)*(.7+.4*plume),center.w);
      colorValue=atmosphere(tone*mix(uWarm,uShade,.27),pos);
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader: `
    varying vec3 colorValue;
    void main(){gl_FragColor=vec4(colorValue,1.);}
    `,
  })
  const birds = new T.Mesh(geo, mat)
  birds.frustumCulled = false
  birds.layers.set(1)
  world.add(birds)
}
