// Produce one double-clickable HTML file with no network requests.
import { readFileSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
const bytes = (file) => readFileSync(join('dist', file))
const text = (file) => bytes(file).toString('utf8')
const types = {
  '.svg': 'image/svg+xml',
  '.bin': 'application/octet-stream',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
}
const assets = {}
for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  const type = types[extname(entry.name)]
  if (!entry.isFile() || !type) continue
  const name = join(entry.parentPath, entry.name)
    .replaceAll('\\', '/')
    .replace(/^dist\//, '')
  const model = extname(name) === '.glb'
  const content = model ? gzipSync(bytes(name), { level: 9 }) : bytes(name)
  assets[name] = 'data:' + (model ? 'application/gzip' : type) + ';base64,' + content.toString('base64')
}
let html = text('index.html').replace('./icon.svg', assets['icon.svg'])
delete assets['icon.svg']
html = html.replace(
  /<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/,
  (_, path) => '<style>' + text(path) + '</style>',
)
html = html.replace(
  /<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/,
  (_, path) =>
    '<script>window.FLYBY_ASSETS=' +
    JSON.stringify(assets) +
    '</script>\n' +
    '<script type="module">' +
    text(path).replace(/<\/script/gi, '<\\/script') +
    '</script>',
)
html = html.replace(
  '</body>',
  () => '<script type="text/plain" id="dependency-notices">' + text('credits.txt') + '</script></body>',
)
if (!html.includes('window.FLYBY_ASSETS=') || html.includes('href="./assets/'))
  throw Error('Portable packaging failed')
mkdirSync('play', { recursive: true })
writeFileSync('play/Flyby.html', html)
console.log(
  'Portable build · ' +
    (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) +
    ' MiB, ' +
    Object.keys(assets).length +
    ' embedded resources',
)
