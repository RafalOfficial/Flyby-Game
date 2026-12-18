import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { decodeHeight } from './elevation.js'
import { aircraft } from './flight.js'

export const assetURL = (key) => window.FLYBY_ASSETS?.[key] || './' + key
async function file(name) {
  const uri = assetURL(name)
  const request = await fetch(uri)
  if (!request.ok) throw Error('Could not load ' + name)
  if (uri.startsWith('data:application/gzip;'))
    return new Response(request.body.pipeThrough(new DecompressionStream('gzip')))
  return request
}
async function compressed(name) {
  const fileData = await file(name)
  const stream = fileData.body.pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}
const gltf = new GLTFLoader()
const textureLoader = new T.TextureLoader()
export async function loadAssets(progress) {
  const textures = {}
  const fleet = {}
  let done = 0
  const loaded = () => progress(++done / 12)
  const [map, coast] = await Promise.all([
    compressed('islands.bin').then((raw) => {
      loaded()
      return decodeHeight(new Uint8Array(raw))
    }),
    compressed('coast.bin').then(async (raw) => {
      const { scene } = await gltf.parseAsync(raw, '')
      const geometries = Object.fromEntries(scene.children.map((o) => [o.name, o.geometry]))
      loaded()
      return geometries
    }),
    ...['cumulus', 'sun', 'mineral', 'swell', 'woodland'].map(async (key) => {
      const tex = await textureLoader.loadAsync(assetURL(key + '.webp'))
      tex.flipY = false
      if (key !== 'sun') tex.wrapS = T.RepeatWrapping
      if (key === 'mineral' || key === 'swell') tex.wrapT = T.RepeatWrapping
      textures[key] = tex
      loaded()
    }),
    ...aircraft.map(async ({ id }) => {
      const data = await file('fleet/' + id + '.glb')
      const asset = await gltf.parseAsync(await data.arrayBuffer(), '')
      fleet[id] = asset.scene
      loaded()
    }),
  ])
  return { map, textures, fleet, coast }
}
