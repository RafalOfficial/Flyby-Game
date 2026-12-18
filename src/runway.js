import * as T from 'three'
import { common, uniform } from './atmosphere.js'
import { groundShadow, aircraftShadow } from './shadows.js'
import { field, gearHeight } from './airfield.js'
import { random } from './forest.js'

// Put all paint on a single mipmapped surface. Separate thin strips of geometry
// can fight with the asphalt in the depth buffer from a low glide angle.
function pavement(compact) {
  const c = document.createElement('canvas')
  c.width = compact ? 512 : 1024
  c.height = compact ? 2048 : 4096
  const ctx = c.getContext('2d')
  const rng = random(24967)
  const l = field.length
  ctx.scale(c.width / 272, c.height / (l + 80))
  ctx.translate(106, l + 40)
  ctx.scale(1, -1)
  function box(x, n, w, h, color) {
    ctx.fillStyle = color
    ctx.fillRect(x - w * 0.5, n - h * 0.5, w, h)
  }
  ctx.fillStyle = '#849148'
  ctx.fillRect(-106, -40, 272, l + 80)
  for (let i = 0; i < 97; i++) box(9, i * 15 - 30, 320, 7.5, '#cbd27420')
  for (let i = 0; i < 9500; i++)
    box(-106 + rng() * 272, -40 + rng() * (l + 80), 0.18 + rng() * 3, 0.34 + rng() * 0.75, '#454e261d')
  box(0, l * 0.5, 64, l + 11, '#aa956d')
  box(0, l * 0.5, 60, l + 7, '#646057')
  box(0, l * 0.5, field.width, l, '#42464a')
  box(104, l * 0.5, 106, l - 172, '#959489')
  for (let ix = 0; ix < 12; ix++)
    for (let j = 0; j < 125; j++) {
      box(56 + ix * 9, 91 + j * 9, 8.9, 8.9, 'rgba(249,249,245,' + rng() * 0.101 + ')')
      if (ix % 4 === 0) box(56 + ix * 9, 91 + j * 9, 0.11, 9, '#29282266')
    }
  const yellow = '#ffbd30'
  for (let i = 0; i < 4; i++) {
    const pn = 189 + i * 315
    box(44, pn, 32, 20, '#57595b')
    box(44, pn, 32, 0.59, yellow)
    for (const s of [-1, 1]) {
      box(36, pn + 6 * s, 16, 0.21, yellow)
      box(46 + s * 0.6, pn, 0.6, 12, yellow)
    }
  }
  box(62, l * 0.5, 0.48, l - 204, yellow)
  for (let j = 0; j < 24; j++) {
    box(80, 124 + 47 * j, 36, 0.38, yellow)
    box(94, 124 + 47 * j, 0.42, 7, yellow)
  }
  const white = '#fbfaf3'
  for (const sign of [-1, 1]) {
    box(sign * 26, l * 0.5, 0.51, l - 6, white)
    for (let i = 0; i < 8; i++) {
      box(sign * (3 + i * 2.94), 28, 1.63, 30, white)
      box(sign * (3 + i * 2.94), l - 28, 1.63, 30, white)
    }
    for (const j of [144, 225, 323, l - 144, l - 225, l - 323]) {
      box(14 * sign, j, j === 144 || j === l - 144 ? 5.8 : 2.41, 31, white)
    }
  }
  for (let i = 0; i < 25; i++) box(0, 111 + i * 46, 1.12, 23, white)
  function number(n, angle, value) {
    ctx.save()
    ctx.translate(0, n)
    ctx.rotate(angle)
    ctx.scale(0.68, -1)
    ctx.font = 'bold 34px Arial,sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = white
    ctx.fillText(value, 0, 0)
    ctx.restore()
  }
  number(68, 0, '36')
  number(l - 68, Math.PI, '18')
  for (let i = 0; i < 2500; i++) {
    const side = rng() > 0.5 ? 1 : -1
    const stretch = rng() * 177 + 25
    const pn = 96 + rng() * 309
    box((1.29 + rng() * 5.1) * side, rng() > 0.5 ? pn : l - pn, 0.12 + rng() * 0.36, stretch, '#17111a0a')
  }
  for (let i = 0; i < 260; i++) box(0, rng() * l, field.width, 0.13, '#c8d2cf18')
  const tex = new T.CanvasTexture(c)
  tex.anisotropy = 8
  return tex
}

export function runway(scene, u) {
  const lamps = runwayLights(scene, u)
  const geo = new T.PlaneGeometry(272, field.length + 80).rotateX(-Math.PI * 0.5)
  const mat = new T.ShaderMaterial({
    uniforms: { ...u, uRunway: uniform(null) },
    vertexShader: `
      varying vec3 world;
      varying vec2 uv0;
      void main(){
        uv0=uv;
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader:
      common +
      groundShadow +
      aircraftShadow +
      `
      uniform sampler2D uRunway;
      varying vec3 world;
      varying vec2 uv0;
      void main() {
        vec3 col=texture2D(uRunway,uv0).rgb;
        vec3 micro=texture2D(uMineral,world.xz*.19).rgb;
        vec3 detail=texture2D(uMineral,world.xz*.016).rgb;
        float turf=smoothstep(.02,.14,col.g-col.b);
        col*=.837+.198*micro.g+.135*detail.r;
        col*=1.+turf*(.44*detail.b+.22*micro.r-.35);
        vec3 view=normalize(cameraPosition-world);
        vec3 light=lit(col,vec3(0.,1.,0.),shelter(world));
        light+=uWarm*pow(max(dot(view,reflect(-uSun,vec3(0.,1.,0.))),.0),24.)*.086;
        gl_FragColor=vec4(atmosphere(incidentLight(light,world)*aircraftShade(world),world),1.);
      }
    `,
  })
  const mesh = new T.Mesh(geo, mat)
  // The reflecting camera is below the tarmac and cannot see its front.
  mesh.layers.set(1)
  mesh.position.set(field.x + 30, field.elevation, -field.north - field.length / 2)
  mesh.visible = false
  scene.add(mesh)
  function prepare(engine, compact) {
    const surface = pavement(compact)
    mat.uniforms.uRunway.value = surface
    engine.initTexture(surface)
  }
  function update(cam, sim) {
    mesh.visible = mesh.position.distanceTo(cam.position) < 5700
    lamps.visible = mesh.position.distanceToSquared(cam.position) < 2680 * 2680
    const remaining = field.north + sim.z + 160
    lamps.material.uniforms.uApproach.value =
      remaining > 0 && Math.abs(sim.x - field.x) < 238
        ? (sim.y - field.elevation - gearHeight(sim.plane)) / remaining
        : -1
  }
  return { prepare, update }
}

// Four approach lights. On the reference glide path, the two inboard lamps
// are red and the two outboard lamps white. The colour follows the aircraft.
function runwayLights(scene, u) {
  const vertices = [],
    states = []
  function add(x, n, height, kind) {
    vertices.push(field.x + x, field.elevation + height, -field.north - n)
    states.push(kind)
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 42; i++) add(29.4 * s, 8 + i * 32.1, 0.56, i < 2 ? -1 : i > 39 ? -2 : 0)
    for (let j = 0; j < 6; j++) {
      add(s * (13 + j * 2.7), 1, 0.31, -1)
      add(s * (13 + j * 2.7), field.length - 1, 0.31, -2)
    }
  }
  for (let i = 0; i < 4; i++) add(-42 - i * 6, 159.44, 0.95, 0.074 - i * 0.006)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('indicator', new T.Float32BufferAttribute(states, 1))
  const mat = new T.ShaderMaterial({
    uniforms: { uApproach: uniform(-1), uTwilight: u.uTwilight },
    transparent: true,
    depthWrite: false,
    vertexShader: `
    uniform float uApproach,uTwilight;
    attribute float indicator;
    varying vec4 light;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      float strength=1.-smoothstep(1220.,1850.,-view.z);
      vec3 red=vec3(1.,.112,.053);
      vec3 warm=vec3(1.,.948,.76);
      if(indicator>0.){
        gl_PointSize=clamp(2750./max(1.,-view.z),8.6,19.);
        light=vec4(uApproach<indicator?red:vec3(1.),strength*step(-.4,uApproach));
      }else{
        gl_PointSize=clamp(1920./max(1.,-view.z),4.,16.);
        vec3 bulb=indicator< -1.5 ? red:indicator<-.5?vec3(.29,1.,.61):warm;
        light=vec4(bulb,strength*(.54+.46*uTwilight));
      }
    }`,
    fragmentShader: `
    varying vec4 light;
    void main() {
      float d=length(gl_PointCoord-.5)*2.;
      float a=1.-smoothstep(.24,.43,d)+.64*(1.-smoothstep(.15,.98,d));
      gl_FragColor=vec4(light.rgb,light.a*min(1.,a));
    }`,
  })
  const lights = new T.Points(geo, mat)
  lights.layers.set(1)
  lights.renderOrder = 3
  scene.add(lights)
  return lights
}
