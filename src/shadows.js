import * as T from 'three'
import { uniform } from './atmosphere.js'

// Keep the atlas stationary between updates. The plane has its own moving shadow map.
export function localShadows(world, u) {
  const half = 1270
  const camera = new T.OrthographicCamera(-half, half, half, -half, 10, 8200)
  camera.layers.set(2)
  const target = new T.WebGLRenderTarget(1, 1)
  target.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType)
  target.depthTexture.compareFunction = T.LessEqualCompare
  target.depthTexture.minFilter = target.depthTexture.magFilter = T.LinearFilter
  const proj = new T.Matrix4(),
    center = new T.Vector3(),
    prior = new T.Vector3(1e6, 0, 0)
  u.uLocalMap = uniform(target.depthTexture)
  u.uLocalView = uniform(proj)
  u.uLocalSize = uniform(0)
  u.uCasting = uniform(false)
  let allocated = false
  return function update(engine, view, q, force) {
    if (!q.shadow) {
      // Some WebGL drivers validate every sampler even when its shader
      // branch is disabled. Start Low with a valid 1x1 comparison texture.
      if (!allocated) {
        engine.initRenderTarget(target)
        allocated = true
      }
      u.uLocalSize.value = 0
      return
    }
    const size = q.mirror < 500 ? 1024 : q.mirror < 900 ? 2048 : 3072
    if (!force && size === u.uLocalSize.value && prior.distanceToSquared(view.position) < 225 * 225) return
    prior.copy(view.position)
    target.setSize(size, size)
    u.uLocalSize.value = size
    center.copy(prior)
    center.y = Math.max(0, center.y - 168)
    camera.position.copy(u.uSun.value).multiplyScalar(3970).add(center)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    engine.setRenderTarget(target)
    allocated = true
    u.uCasting.value = true
    engine.render(world, camera)
    u.uCasting.value = false
    engine.setRenderTarget(null)
  }
}
export const groundShadow = `
  uniform highp sampler2DShadow uLocalMap;
  uniform mat4 uLocalView;
  uniform float uLocalSize;
  float shelter(vec3 pos) {
    if(uLocalSize<1.)return 1.;
    vec3 uv=(uLocalView*vec4(pos,1.)).xyz*.5+.5;
    float outer=max(abs(uv.x-.5),abs(uv.y-.5));
    if(outer>.498)return 1.;
    uv.z-=.00017;
    vec2 d=vec2(.73,.38)/uLocalSize;
    float c=texture(uLocalMap,uv+vec3(d,0.))+
            texture(uLocalMap,uv-vec3(d,0.))+
            texture(uLocalMap,uv+vec3(-d.y,d.x,0.))+
            texture(uLocalMap,uv+vec3(d.y,-d.x,0.));
    // Soften the shadow of a very distant caster across a valley.
    float contact=texture(uLocalMap,uv-vec3(0.,0.,.026));
    return mix(1.,.29+.1775*c,(.31+.69*contact)*(1.-smoothstep(.38,.49,outer)));
  }
`

// A small silhouette pass follows the aircraft over water, terrain and concrete.
// The much larger stationary map above only needs to refresh when changing areas.
export function flightShadow(air, u) {
  const lens = new T.OrthographicCamera(-12, 12, 12, -12, 1, 55)
  const target = new T.WebGLRenderTarget(192, 192, { depthBuffer: false })
  const scattered = new T.WebGLRenderTarget(576, 576, { depthBuffer: false })
  const debrisLens = new T.OrthographicCamera(-39, 39, 39, -39, 1, 152)
  debrisLens.layers.enable(3)
  const projection = new T.Matrix4()
  const matte = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide })
  u.uSilhouette = uniform(target.texture)
  u.uCastFrom = uniform(projection)
  u.uStrength = uniform(0)
  return function update(engine, clearance, quality, show, broken = false) {
    const strength = show && quality.shadow ? 1 - clamp01((clearance - 25) / 94) : 0
    u.uStrength.value = strength
    if (!strength) return
    const camera = broken ? debrisLens : lens
    const buffer = broken ? scattered : target
    u.uSilhouette.value = buffer.texture
    camera.position
      .copy(u.uSun.value)
      .multiplyScalar(broken ? 64 : 23)
      .add(air.plane.position)
    camera.lookAt(air.plane.position)
    camera.updateMatrixWorld()
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const shadows = engine.shadowMap.enabled
    engine.shadowMap.enabled = false
    engine.setRenderTarget(buffer)
    air.scene.overrideMaterial = matte
    engine.render(air.scene, camera)
    air.scene.overrideMaterial = null
    engine.setRenderTarget(null)
    engine.shadowMap.enabled = shadows
  }
}
function clamp01(x) {
  return Math.max(0, Math.min(1, x))
}
export const aircraftShadow = `
  uniform sampler2D uSilhouette;
  uniform mat4 uCastFrom;
  uniform float uStrength;
  float aircraftShade(vec3 p) {
    if(uStrength<.01)return 1.;
    vec3 uv=(uCastFrom*vec4(p,1.)).xyz*.5+.5;
    if(max(abs(uv.x-.5),abs(uv.y-.5))>.48||uv.z<.23)return 1.;
    float t=.002+(1.-uStrength)*.018;
    vec2 d=vec2(t,.35*t);
    float v=texture2D(uSilhouette,uv.xy+d).r+texture2D(uSilhouette,uv.xy-d).r+
            texture2D(uSilhouette,uv.xy+vec2(-d.y,d.x)).r+texture2D(uSilhouette,uv.xy+vec2(d.y,-d.x)).r;
    return 1.-v*.145*uStrength;
  }
`
