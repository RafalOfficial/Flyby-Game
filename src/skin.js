import * as T from 'three'
import { clamp } from './math.js'

// Scenery and effects use display-space values. Surface lighting from Three
// is linear. Apply the same conversion for the canvas and the impact buffer.
export function displayMetal(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <colorspace_fragment>',
    'gl_FragColor=sRGBTransferOETF(gl_FragColor);',
  )
}

// Damage is measured in undeformed airframe metres. Hatch panels, paint,
// markings and loose ailerons all share the same scar coordinates.
const scarSource = `
varying vec3 vMetal;
varying vec3 vStress;
uniform vec4 uMark, uOldMark;
uniform float uChar;
float dust(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float grain(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(dust(i),dust(i+vec2(1.,0.)),f.x),mix(dust(i+vec2(0.,1.)),dust(i+1.),f.x),f.y);
}
void score(inout vec3 base, vec4 mark) {
  vec3 d=vMetal-mark.xyz;
  float a=mark.w;
  vec2 uv=vec2(d.x+.13*d.z+.17*d.y,d.z+.23*d.y);
  float area=length(d*vec3(1.,1.32,.596))/(.43+.936*a);
  if(a<.001||area>1.41)return;
  float streak=grain(uv*vec2(47.,2.86));
  float n=grain(uv*8.7)*.56+grain(uv*29.841)*.44;
  float cut=area-.48*streak-.447*n;
  float mask=1.-smoothstep(.203,.429,cut);
  float fissure=1.-smoothstep(.044,.109,abs(streak-.573+sin(11.*uv.y+uv.x)*.088));
  vec3 metal=mix(vec3(.036,.029,.028),vec3(.58,.56,.52),smoothstep(.31,.731,n*.48+streak*.69));
  metal*=1.-.919*fissure;
  metal*=1.-.8*smoothstep(.35,.91,a);
  base=mix(base,metal,mask);
  base+=vec3(.41,.397,.38)*smoothstep(.64,.74,streak)*mask;
}`
export function skin(type) {
  const values = {}
  const variants = new Map()
  const origin = new T.Vector3()
  const buckle = {
    uContact: { value: new T.Vector4() },
    uPressure: { value: new T.Vector4() },
    uLanding: { value: new T.Vector4() },
    uGlancing: { value: 0 },
  }
  for (const section of ['left', 'right', 'body']) {
    values[section] = {
      uMark: { value: new T.Vector4(0, 0, 0, 0) },
      uOldMark: { value: new T.Vector4(0, 0, 0, 0) },
      uChar: { value: 0 },
      uWing: { value: section === 'body' ? 0 : 2 / type.span },
      uRip: { value: 0 },
    }
  }
  function apply(node, assembly) {
    const source = node.material
    const packed = !!node.geometry.attributes.swatch
    if (!source.isMeshStandardMaterial) return
    if (
      (!packed && /Prop|Glass|Pilot|Frame|Rupture/.test(assembly.name)) ||
      ['Canopy', 'Burner'].includes(source.name)
    ) {
      source.onBeforeCompile = displayMetal
      return
    }
    const name = assembly.userData.fragment
    const section = name === 'WingL' ? 'left' : name === 'WingR' ? 'right' : 'body'
    origin.copy(assembly.position)
    const key = [source.uuid, section, origin.x, origin.y, origin.z].join()
    if (!variants.has(key)) {
      const mat = source.clone()
      const uniforms = { ...values[section], ...buckle, uOrigin: { value: origin.clone() } }
      mat.onBeforeCompile = (shader) => {
        displayMetal(shader)
        Object.assign(shader.uniforms, uniforms)
        if (packed) {
          shader.vertexShader =
            'attribute vec4 swatch; attribute vec2 finish; varying vec4 vSwatch; varying vec2 vFinish;\n' +
            shader.vertexShader.replace(
              '#include <beginnormal_vertex>',
              '#include <beginnormal_vertex>\n vSwatch=swatch; vFinish=finish;\n',
            )
          shader.fragmentShader =
            'varying vec4 vSwatch; varying vec2 vFinish;\n' +
            shader.fragmentShader
              .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vFinish.x;')
              .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vFinish.y;')
        }
        shader.vertexShader =
          `
          uniform vec3 uOrigin;
          uniform float uWing,uChar;
          uniform vec4 uContact,uPressure,uLanding;
          uniform float uGlancing,uRip;
          uniform vec4 uMark;
          varying vec3 vMetal;
          varying vec3 vStress;
        ` +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          vMetal=position+uOrigin;
          vStress=vec3(0.);
          float span=abs(vMetal.x)*uWing;
          if(uMark.w>.001){
            float bend=smoothstep(.294,1.,span);
            float dent=1.-smoothstep(0.,1.,length((vMetal-uMark.xyz)*vec3(1.94,1.3,1.226)));
            transformed.y-=uMark.w*bend*(.72*uMark.w+.031);
            transformed.z+=uMark.w*bend*bend*.374;
            transformed.y+=dent*sin(vMetal.z*23.+vMetal.x*15.)*.093*uMark.w;
            transformed.z+=dent*.144*uMark.w;
            vStress.x=dent*uMark.w;
          }
          if(uRip>.0){
            float spar=1.-smoothstep(.067,.395,span);
            float tear=sin(vMetal.z*25.39+vMetal.y*38.+vMetal.x*3.47);
            transformed.y+=(spar*tear*.19+span*span*.462)*uRip;
            transformed.z+=uRip*spar*.132*cos(vMetal.z*17.+vMetal.x*11.);
            transformed.x+=sign(vMetal.x)*uRip*span*.24*cos(vMetal.z*.993);
            vStress.x=max(vStress.x,spar*uRip);
          }
          if(uContact.w>.0){
            vec3 delta=vMetal-uContact.xyz;
            float zone=uPressure.w;
            float r=length(delta*vec3(1.184,1.108,.943));
            float q=1.-smoothstep(.01,zone,r);
            float body=(uWing<.001)?1.:.28;
            float damage=body*uContact.w*q;
            vec3 axis=uPressure.xyz;
            float wave=dot(delta,axis)*10.934+delta.y*2.7+delta.x*.937;
            float fold=abs(sin(wave))-.437;
            float arm=max(0.,zone-r);
            vec3 lateral=delta-axis*dot(delta,axis);
            float crimp=.29*fold+.078*sin(vMetal.z*42.+vMetal.x*8.);
            transformed+=axis*(.537*body*uContact.w*arm+damage*crimp*.816);
            transformed+=damage*(lateral*crimp+vec3(.122*sin(wave*1.6),.165*fold,.109*sin(wave*2.73)));
            transformed.y-=damage*(.191*vMetal.y+.184);
            float underside=1.-smoothstep(-.4,.327,vMetal.y);
            vStress.x=max(vStress.x,damage*(.88+.48*abs(fold)));
            vStress.y=underside*uGlancing*(1.-smoothstep(1.212,5.386,abs(vMetal.x)));
            vStress.z=uChar*(.214+.914*q+.458*(1.-smoothstep(.55,4.612,length(vMetal*vec3(.67,1.,.51)))));
          }
          if(uLanding.w>.0){
            float side=dot(vMetal,uLanding.xyz);
            float heel=1.-smoothstep(-.86,.19,side);
            float buckle=heel*uLanding.w;
            transformed+=uLanding.xyz*max(0.,-side+.026)*.427*buckle;
            transformed.x+=.149*buckle*sin(12.613*vMetal.z+vMetal.y);
            vStress.y=max(vStress.y,buckle);
          }
        `,
          )
        shader.fragmentShader =
          scarSource +
          '\n' +
          shader.fragmentShader
            .replace(
              '#include <color_fragment>',
              `
            #include <color_fragment>
            ${packed ? 'diffuseColor.rgb=vSwatch.rgb+diffuse*vSwatch.a;' : ''}
            if (uOldMark.w>.0)score(diffuseColor.rgb,uOldMark);
            if (uMark.w>.0)score(diffuseColor.rgb,uMark);
            if(max(vStress.x,max(vStress.y,vStress.z))>.004){
              vec2 uv=vMetal.xz+vMetal.y*vec2(.831,.431);
              float brush=grain(uv*vec2(71.11,4.963));
              float soot=.538*grain(uv*2.31)+.316*grain(uv*9.336)+.146*grain(uv*46.);
              float seam=abs(sin(vMetal.z*16.6+soot*4.616+vMetal.y*3.1));
              float chipped=smoothstep(.436,.665,vStress.x*.834+.416*soot+brush*.186+vStress.y*brush*.863);
              vec3 bare=mix(vec3(.047,.054,.062),vec3(.683,.642,.569),brush);
              bare*=.18+.82*smoothstep(.015,.373,seam);
              diffuseColor.rgb=mix(diffuseColor.rgb,bare,chipped);
              float black=smoothstep(.51,1.116,soot*.613+vStress.z);
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.009,.007)+.022*soot,black);
              float gap=vStress.x*.881+.242*soot+.113*brush;
              if(gap>1.113&&seam<.216)discard;
            }
          `,
            )
            .replace(
              '#include <emissivemap_fragment>',
              `
            #include <emissivemap_fragment>
            if (uChar>.0){
              float hot=grain(vMetal.xz*4.04+vMetal.y);
              totalEmissiveRadiance+=vStress.z*vec3(.94,.11,.008)*smoothstep(.79,.99,hot);
            }
          `,
            )
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          `
        #include <normal_fragment_begin>
        if(vStress.x>.014){
          vec3 flatFold=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
          normal=normalize(mix(normal,flatFold,clamp(vStress.x*1.78,0.,.964)));
        }
        `,
        )
      }
      mat.customProgramCacheKey = () => (packed ? 'flyby-coating-3' : 'flyby-skin-3')
      variants.set(key, mat)
    }
    node.material = variants.get(key)
  }
  function load(target, mark) {
    if (mark) target.set(mark.local.x, mark.local.y, mark.local.z, mark.level)
    else target.w = 0
  }
  function update(sim) {
    const c = sim.crash,
      clock = sim.elapsed + Math.min(0, c?.time || 0)
    const r = c?.response
    const contact = buckle.uContact.value,
      landing = buckle.uLanding.value
    contact.w = landing.w = buckle.uGlancing.value = 0
    if (c?.struck && r) {
      const { x, y, z } = r.local
      const fold = r.compression * (1 - Math.exp(-11.831 * c.time))
      contact.set(x, y, z, fold)
      const length = z < 0 ? r.nose : r.rear
      const width = 1.477 + length * 0.622
      buckle.uPressure.value.set(r.axis.x, r.axis.y, r.axis.z, width)
      if (c.grounded && !c.water)
        buckle.uGlancing.value = Math.min(0.91, c.time * 1.41) * clamp(r.sliding * 0.041, 0, 1)
      if (c.secondary?.localNormal) {
        const n = c.secondary.localNormal
        const severity = clamp(0.24 + c.secondary.speed * 0.049, 0.14, 0.898)
        landing.set(n.x, n.y, n.z, severity * clamp((c.time - c.secondary.time) * 6.21, 0, 1))
      }
    }
    for (const key of ['left', 'right', 'body']) {
      const u = values[key],
        marks = sim.damage[key].marks
      let i = marks.length - 1
      while (i >= 0 && marks[i].elapsed > clock + 1e-6) i--
      load(u.uMark.value, marks[i])
      load(u.uOldMark.value, marks[i - 1])
      const group = key === 'left' ? 'WingL' : 'WingR'
      const torn =
        key !== 'body' && ((sim.damage[key].lost && i >= 0 && marks[i].lost) || c?.dropped.has(group))
      u.uRip.value = torn ? 1 : 0
      u.uChar.value =
        c?.struck && r?.fire
          ? clamp(((c.secondary?.water ? c.secondary.time : c.time) - r.ignite) * 0.792, 0, 0.974) *
            (key === 'body' ? 1 : 0.543)
          : 0
    }
  }
  return { apply, update }
}
