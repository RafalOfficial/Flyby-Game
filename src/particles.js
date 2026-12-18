import * as T from 'three'
import { random } from './forest.js'
import { floorAt } from './damage.js'

// One instanced draw, sorted in camera space. World positions and dimensions
// stay in metres. Only sparks and droplets are stretched along their velocity.
const vertex = `
  attribute vec4 center,fx,motion;
  attribute float floorY;
  varying float ground;
  varying vec2 uv0;
  varying vec4 style;
  varying float edgeLight;
  void main(){
    vec4 p=viewMatrix*vec4(center.xyz,1.);
    vec2 local=position.xy;
    vec2 a=vec2(cos(fx.w),sin(fx.w));
    if(fx.x==3.||fx.x==4.){
      vec2 speed=(mat3(viewMatrix)*motion.xyz).xy;
      a=normalize(vec2(speed.y,-speed.x)+vec2(.0001));
    }
    vec2 dir=mat2(a,vec2(-a.y,a.x))*(local*vec2(motion.w,1.));
    edgeLight=dir.y;
    ground=(center.y+dot(viewMatrix[1].xy,dir)*center.w-floorY)/(.064+center.w*.41);
    p.xy+=dir*center.w;
    uv0=local;
    style=fx;
    gl_Position=projectionMatrix*p;
  }
`
const fragment = `
  uniform sampler2D noiseMap;
  uniform float seconds;
  varying float ground;
  varying vec2 uv0;
  varying vec4 style;
  varying float edgeLight;
  float noise(vec2 p){return texture2D(noiseMap,p*(1./128.)).r;}
  float clouds(vec2 p){
    mat2 m=mat2(1.39,1.53,-1.53,1.39);
    float n=.46*noise(p);
    p=m*p;
    n+=.291*noise(p);
    p=m*p;
    return n+.163*noise(p)+.086*noise(m*p);
  }
  vec3 flame(float h){
    vec3 col=mix(vec3(.087,.043,.039),vec3(.804,.134,.009),smoothstep(.07,.338,h));
    col=mix(col,vec3(1.,.452,.031),smoothstep(.261,.541,h));
    col=mix(col,vec3(1.,.882,.318),smoothstep(.461,.791,h));
    return mix(col,vec3(1.,1.,.971),smoothstep(.72,1.04,h));
  }
  void main(){
    vec2 p=uv0;
    float mode=floor(style.x+.5),hot=style.y,opacity=style.z;
    float r=dot(p,p);
    if(r>1.) discard;
    vec3 color;
    float alpha;
    if(mode==2.){
      color=mix(vec3(1.,.372,.044),vec3(1.,.931,.484),hot);
      alpha=opacity*pow(max(0.,1.-r),3.0);
    }else if(mode==3.||mode==4.){
      color=mode==3.?mix(vec3(1.,.277,.037),vec3(1.,.987,.666),hot*(.7+.3*p.y)):vec3(.897,.975,1.);
      alpha=opacity*(1.-smoothstep(.13,.974,r))*(.752+.246*p.y);
    }else if(mode==5.){
      color=mix(vec3(.143,.208,.032),vec3(.622,.681,.09),hot);
      alpha=opacity*(1.-smoothstep(.47,.64,r));
    }else{
      bool spray=mode==1.;
      bool fire=mode==6.;
      float phase=style.w*147.132;
      vec2 uv=p*(fire?3.5:2.73)+phase;
      uv.y-=seconds*(fire?1.77:.41);
      float billow=clouds(uv);
      float ridge=clouds(uv*1.72+billow*2.35+seconds*.412);
      float density=.686*billow+.314*ridge;
      float margin=1.-r+1.86*(density-.534);
      float lighting=clamp(.476+.368*edgeLight+1.247*(ridge-.462),.018,1.);
      float fade=1.-smoothstep(.58,1.,r);
      if(spray){
        alpha=opacity*fade*smoothstep(-.218,.674,margin)*(1.08-.48*billow);
        color=mix(vec3(.477,.702,.794),vec3(.986,1.,1.),lighting+.077);
      }else if(mode==8.){
        alpha=opacity*fade*smoothstep(.0,.831,margin);
        color=mix(vec3(.281,.208,.168),vec3(.861,.716,.499),lighting);
      }else{
        float temp=hot+(density-.536)*1.51-.349*r-.133*max(0.,edgeLight);
        vec3 charcoal=mix(vec3(.059,.053,.057),vec3(.31,.304,.294),lighting*lighting);
        charcoal+=vec3(.198,.057,.006)*clamp(hot+.24,0.,1.);
        color=mix(charcoal,flame(temp),smoothstep(.05,.313,temp));
        alpha=opacity*fade*smoothstep(fire?.055:-.114,fire?.611:.739,margin+hot*.066);
        if(fire)alpha*=smoothstep(.025,.348,temp);
      }
    }
    alpha*=smoothstep(.0,1.,ground);
    if(alpha<.006)discard;
    gl_FragColor=vec4(color,clamp(alpha,0.,1.));
  }
`

export function particles(scene) {
  const capacity = 560
  const rng = random(84721)
  const map = new T.DataTexture(
    Uint8Array.from({ length: 128 * 128 }, () => rng() * 256),
    128,
    128,
    T.RedFormat,
  )
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const base = new T.PlaneGeometry(2, 2)
  const geo = new T.InstancedBufferGeometry()
  geo.index = base.index
  geo.setAttribute('position', base.attributes.position)
  const stream = (name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    a.setUsage(T.DynamicDrawUsage)
    geo.setAttribute(name, a)
    return a
  }
  const pos = stream('center'),
    fx = stream('fx'),
    direction = stream('motion')
  const floor = new T.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('floorY', floor)
  const mat = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: { noiseMap: { value: map }, seconds: { value: 0 } },
    transparent: true,
    depthWrite: false,
  })
  const mesh = new T.Mesh(geo, mat)
  mesh.frustumCulled = false
  scene.add(mesh)
  const rows = Array.from({ length: capacity }, () => ({}))
  const ordered = []
  let length = 0
  function add(mode, x, y, z, size, hot, opacity, spin, aspect = 1, vx = 0, vy = 0, vz = 0) {
    if (length >= capacity || opacity <= 0.008 || size <= 0.003) return
    const a = rows[length++]
    a.x = x
    a.y = y
    a.z = z
    a.r = size
    a.mode = mode
    a.hot = hot
    a.spin = spin
    a.alpha = opacity
    a.aspect = aspect
    a.vx = vx
    a.vy = vy
    a.vz = vz
  }
  function submit(camera, time, sim) {
    mesh.visible = length > 0
    geo.instanceCount = length
    if (!length) return false
    const v = camera.matrixWorldInverse.elements
    mat.uniforms.seconds.value = time
    for (let i = 0; i < length; i++) {
      const row = rows[i]
      row.depth = row.x * v[2] + row.y * v[6] + row.z * v[10] + v[14]
      ordered[i] = row
    }
    ordered.length = length
    ordered.sort((a, b) => a.depth - b.depth)
    for (let i = 0; i < length; i++) {
      const a = ordered[i]
      floor.setX(i, floorAt(sim, a.x, a.z))
      pos.setXYZW(i, a.x, a.y, a.z, a.r)
      fx.setXYZW(i, a.mode, a.hot, a.alpha, a.spin)
      direction.setXYZW(i, a.vx, a.vy, a.vz, a.aspect)
    }
    floor.needsUpdate = pos.needsUpdate = fx.needsUpdate = direction.needsUpdate = true
    length = 0
    return true
  }
  return { add, submit }
}
