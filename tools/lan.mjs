// Manual preview on a private subnet.
// Keep a snapshot so rebuilding on disk can't mix files from two versions.
import { createServer } from 'node:http'
import { BlockList } from 'node:net'
import { networkInterfaces } from 'node:os'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, relative, extname, join } from 'node:path'

const privateBlocks = [
  ['10.0.0.0', 8],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
].map(([base, prefix]) => {
  const range = new BlockList()
  range.addSubnet(base, prefix, 'ipv4')
  return { range, prefix }
})
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
}
const asset =
  /^\/(?:index\.html|credits\.txt|icon\.svg|flyby\.jpg|(?:cumulus|sun|swell|woodland|mineral)\.webp|(?:islands|coast)\.bin|assets\/index-[\w-]+\.(?:js|css)|fleet\/(?:kestrel|vector|finch|moth|marlin)\.glb)$/

export function localSubnet(requested, adapters = networkInterfaces()) {
  const available = []
  for (const info of Object.values(adapters).flat()) {
    if (info.internal || info.family !== 'IPv4' || !info.cidr) continue
    const host = info.address
    const block = privateBlocks.find(({ range }) => range.check(host, 'ipv4'))
    if (!block) continue
    const bits = Number(info.cidr.split('/')[1])
    if (!Number.isInteger(bits) || bits < block.prefix || bits > 31) continue
    available.push({ host, bits })
  }
  const options = requested ? available.filter((n) => n.host === requested) : available
  if (options.length !== 1) {
    const choices = available.map((n) => n.host).join(', ')
    throw Error(
      choices
        ? 'Choose one private adapter with npm run lan -- <address> from ' + choices
        : 'No active private IPv4 network found.',
    )
  }
  const { host, bits } = options[0]
  const network = new BlockList()
  network.addSubnet(host, bits, 'ipv4')
  return { host, network }
}

export function previewFiles(root) {
  const files = new Map()
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    const key = '/' + relative(root, path).split('\\').join('/')
    if (!asset.test(key)) continue
    files.set(key, { data: readFileSync(path), mime: types[extname(path)] })
  }
  if (!files.has('/index.html') || !files.has('/coast.bin') || files.size !== 18)
    throw Error('Incomplete game build. Run npm run build first.')
  return files
}

export function handler({ host, network }, files, port) {
  return (req, res) => {
    const ip = req.socket.remoteAddress
    const deny = (status, headers = {}) => {
      res.writeHead(status, headers)
      res.end()
    }
    if (!ip || !network.check(ip, 'ipv4') || req.headers.host !== host + ':' + port) return deny(403)
    if (!['GET', 'HEAD'].includes(req.method)) return deny(405, { Allow: 'GET, HEAD' })
    const name = req.url.split('?')[0]
    const file = files.get(name === '/' ? '/index.html' : name)
    if (!file) return deny(404)
    res.writeHead(200, {
      'Content-Type': file.mime,
      'Content-Length': file.data.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    })
    res.end(req.method === 'HEAD' ? undefined : file.data)
  }
}

if (import.meta.main) {
  try {
    const subnet = localSubnet(process.argv[2])
    const port = 4173
    const files = previewFiles(resolve('dist'))
    const server = createServer(handler(subnet, files, port))
    server.on('error', (err) => {
      console.error(
        err.code === 'EADDRINUSE' ? 'A server is already using this address and port.' : err.message,
      )
      process.exitCode = 1
    })
    server.listen(port, subnet.host, () =>
      console.log(
        'Flyby · open http://' +
          subnet.host +
          ':' +
          port +
          '/ on the same local network.' +
          ' Press Ctrl+C to stop.',
      ),
    )
  } catch (err) {
    console.error(err.code === 'ENOENT' ? 'Missing game build. Run npm run build first.' : err.message)
    process.exitCode = 1
  }
}
