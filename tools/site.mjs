// Package only the static game. The optional smoke test serves the exact
// bytes from the ZIP under a nested URL on a temporary loopback-only port.
import { createServer } from 'node:http'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { strict as assert } from 'node:assert'
import { zipSync, unzipSync } from 'three/addons/libs/fflate.module.js'
const target = 'play/Flyby-site.zip'
const check = process.argv.includes('--verify')
const payload = {}
for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const path = join(entry.parentPath, entry.name)
  const name = relative('dist', path).replaceAll('\\', '/')
  payload[name] = readFileSync(path)
}
assert.ok(payload['index.html'] && payload['credits.txt'] && payload['islands.bin'] && payload['coast.bin'])
if (!check) {
  mkdirSync('play', { recursive: true })
  // A fixed ZIP timestamp makes identical inputs yield the same archive.
  const ordered = Object.fromEntries(
    Object.keys(payload)
      .sort()
      .map((k) => [k, payload[k]]),
  )
  writeFileSync(target, zipSync(ordered, { level: 7, mtime: new Date(2026, 0, 1) }))
}
const site = unzipSync(new Uint8Array(readFileSync(target)))
assert.deepEqual(Object.keys(site).sort(), Object.keys(payload).sort())
for (const key of Object.keys(site)) assert.ok(payload[key].equals(site[key]), key)
console.log(target, Object.keys(site).length + ' archive members verified byte for byte')
if (check) await verify()
async function verify() {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.bin': 'application/octet-stream',
    '.glb': 'model/gltf-binary',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain',
  }

  const files = new Map(Object.entries(site).map(([name, data]) => ['/Flyby/' + name, data]))
  const errors = []
  const server = createServer((req, res) => {
    const key = req.url === '/Flyby/' ? '/Flyby/index.html' : req.url
    if (!files.has(key)) {
      errors.push(key)
      res.writeHead(404)
      res.end()
      return
    }
    res.setHeader('content-type', mime[extname(key)])
    res.end(files.get(key))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const env = { ...process.env, FLIGHT_URL: 'http://127.0.0.1:' + server.address().port + '/Flyby/' }
    for (const test of ['tools/check.mjs', 'tools/operations.mjs', 'tools/impacts.mjs']) {
      const proc = spawn(process.execPath, [test], { env, stdio: 'inherit', windowsHide: true })
      const [code] = await once(proc, 'exit')
      assert.equal(code, 0)
    }
    assert.deepEqual(errors, [])
    console.log('Passed subdirectory site check without missing files')
  } finally {
    server.close()
  }
}
