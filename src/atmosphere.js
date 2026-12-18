import * as T from 'three'

export const atmospheres = {
  clear: {
    sky: [0.081, 0.375, 0.68],
    edge: [0.795, 0.906, 0.95],
    sun: [1, 0.936, 0.801],
    shadow: [0.485, 0.627, 0.771],
    fog: 1,
    clouds: 1,
  },
  gold: {
    sky: [0.216, 0.373, 0.61],
    edge: [1.0, 0.746, 0.509],
    sun: [1.18, 0.79, 0.51],
    shadow: [0.481, 0.479, 0.637],
    fog: 1.16,
    clouds: 1.07,
  },
  dusk: {
    sky: [0.076, 0.107, 0.298],
    edge: [0.806, 0.508, 0.566],
    sun: [0.795, 0.554, 0.508],
    shadow: [0.272, 0.345, 0.57],
    fog: 1.1,
    clouds: 0.67,
  },
  haze: {
    sky: [0.391, 0.556, 0.641],
    edge: [0.862, 0.881, 0.866],
    sun: [0.861, 0.887, 0.89],
    shadow: [0.531, 0.639, 0.687],
    fog: 1.9,
    clouds: 1.28,
  },
}
export const uniform = (value) => ({ value })
export function initSky(scene, textures) {
  const u = {
    uClock: uniform(0),
    uBlast: uniform(new T.Vector4(0, 0, 0, -1)),
    uBurn: uniform(new T.Vector4(0, 0, 0, 0)),
    uSun: uniform(new T.Vector3(-0.862, 0.73, -0.507).normalize()),
    uSky: uniform(new T.Vector3()),
    uEdge: uniform(new T.Vector3()),
    uWarm: uniform(new T.Vector3()),
    uShade: uniform(new T.Vector3()),
    uMist: uniform(1),
    uClouds: uniform(1),
    uTwilight: uniform(0),
    uCloud: uniform(textures.cumulus),
    uSunlight: uniform(textures.sun),
    uMineral: uniform(textures.mineral),
    uSwell: uniform(textures.swell),
  }
  function change(key) {
    const p = atmospheres[key] || atmospheres.clear
    u.uSky.value.set(...p.sky)
    u.uEdge.value.set(...p.edge)
    u.uWarm.value.set(...p.sun)
    u.uShade.value.set(...p.shadow)
    u.uMist.value = p.fog
    u.uClouds.value = p.clouds
    u.uTwilight.value = key === 'dusk' ? 1 : key === 'gold' ? 0.47 : 0
    u.uSun.value.set(-0.862, key === 'gold' ? 0.275 : key === 'dusk' ? 0.086 : 0.73, -0.507).normalize()
  }
  change('clear')
  const sky = new T.Mesh(
    new T.SphereGeometry(1, 48, 24),
    new T.ShaderMaterial({
      uniforms: u,
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
    }`,
      fragmentShader:
        common +
        `
    varying vec3 vDir;
    void main() {
      vec3 d=normalize(vDir);
      vec3 color=skyLight(d);
      float elev=asin(clamp(d.y,0.,1.));
      vec2 uv=vec2(atan(d.x,-d.z)*.15915494+.529+uClock*.00032,elev*.933);
      vec3 cloud=texture2D(uCloud,uv).rgb;
      float sunD=max(0.,dot(uSun,d));
      color+=max(0.,cloud.b-.33)*smoothstep(.0,.37,d.y)*.19*uWarm;
      float opacity=smoothstep(.22,1.,cloud.r*uClouds)*smoothstep(.024,.19,d.y);
      float scatter=clamp(cloud.g/max(.002,cloud.r),.0,1.15);
      vec3 shaded=mix(uShade*1.17,uEdge,.28);
      vec3 puff=mix(shaded,uWarm*1.044+vec3(.012,.065,.16),smoothstep(.05,.87,scatter));
      puff+=pow(sunD,9.)*uWarm*(.2+.22*scatter);
      color=mix(color,puff,opacity);
      color+=vec3(1.,.844,.535)*pow(sunD,760.)*(1.-opacity*.76);
      color+=smoothstep(.99988,.99996,sunD)*(1.-opacity);
      gl_FragColor=vec4(color,1.);
    }`,
    }),
  )
  sky.renderOrder = -500
  sky.frustumCulled = false
  scene.add(sky)
  return { u, change }
}

export const common = `
  uniform float uClock,uMist,uClouds,uTwilight;
  uniform vec4 uBlast,uBurn;
  uniform vec3 uSun,uWarm,uShade,uEdge,uSky;
  uniform sampler2D uCloud,uSunlight,uMineral,uSwell;
  vec3 incidentLight(vec3 color,vec3 p){
    if(uBurn.w<.001)return color;
    float r=distance(p,uBlast.xyz);
    float d=distance(p,uBurn.xyz);
    float t=uBlast.w;
    float flash=exp(-t*4.)*max(0.,1.-r*.046);
    float heat=max(.0,1.-d*.102);
    float light=flash+heat*heat*(.79+.134*sin(t*24.));
    float charred=(1.-smoothstep(.15,4.7,r))*(.45+.49*texture2D(uMineral,p.xz*.169).g);
    return color*(1.-charred)+vec3(1.,.317,.033)*light*uBurn.w;
  }
  const vec2 mapSize=vec2(2049.,3585.);
  const vec2 origin=vec2(8192.,4096.);
  vec2 chart(vec3 p) {return ((p.xz*vec2(1.,-1.)+origin)*.125+.5)/mapSize;}
  vec3 skyLight(vec3 d) {
    float sunD=max(0.,dot(uSun,d));
    vec3 c=mix(uSky,uEdge,exp(-max(0.,d.y)*3.94));
    c+=uWarm*pow(sunD,5.)*.18+vec3(.038,.081,.109)*smoothstep(0.,.21,d.y);
    c+=uWarm*pow(sunD,21.)*.18;
    return c;
  }
  vec3 atmosphere(vec3 c,vec3 p) {
    vec3 delta=p-cameraPosition;
    float l=length(delta);
    vec3 dir=delta/max(.001,l);
    float h=max(.0,(cameraPosition.y+p.y)*.5);
    float fog=1.-exp(-pow(l*.000211*uMist*exp(-h*.000224),1.37));
    fog=max(fog,smoothstep(7100.,11980.,l));
    vec3 air=mix(mix(uShade*1.09,uSky,.36),skyLight(dir),smoothstep(.13,.96,fog));
    return mix(c,air,clamp(fog,0.,1.));
  }
  vec3 lit(vec3 c,vec3 n,float shade) {
    float direct=clamp(dot(n,uSun),0.,1.);
    vec3 ambient=uShade*(.50+.32*max(0.,n.y)+.11*max(0.,-dot(n,uSun)));
    return c*(ambient+uWarm*direct*.91*shade)*(.56+.44*shade);
  }
`
