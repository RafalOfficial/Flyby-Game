import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handler, localSubnet } from '../tools/lan.mjs'

const address = (ip, bits = 24) => ({ internal: false, family: 'IPv4', address: ip, cidr: ip + '/' + bits })
const wifi = [address('192.168.10.8')]
const other = [address('10.5.0.39', 20)]
const excluded = [
  address('169.254.32.11', 16),
  address('192.0.2.18'),
  address('172.32.0.1'),
  address('192.168.4.4', 12),
  address('10.22.48.216', 32),
]

test('LAN preview binds to one private adapter and honours its prefix', () => {
  const { host, network } = localSubnet(undefined, { wifi, excluded })
  assert.equal(host, '192.168.10.8')
  assert.ok(network.check('192.168.10.126', 'ipv4'))
  assert.ok(!network.check('192.168.11.8', 'ipv4'))
  const manual = localSubnet('10.5.0.39', { wifi, other })
  assert.ok(manual.network.check('10.5.15.102', 'ipv4'))
  assert.ok(!manual.network.check('10.5.16.102', 'ipv4'))
})
test('LAN preview declines ambiguous or unavailable addresses', () => {
  assert.throws(() => localSubnet(undefined, { wifi, other }), /Choose one private adapter/)
  assert.throws(() => localSubnet(undefined, { excluded }), /No active/)
  assert.throws(() => localSubnet('0.0.0.0', { wifi }), /Choose one/)
})
test('LAN preview only reads known static files from clients on the chosen subnet', () => {
  const network = localSubnet(undefined, { wifi })
  const data = Buffer.from('Flyby')
  const files = new Map([['/index.html', { data, mime: 'text/html' }]])
  const respond = handler(network, files, 4173)
  function request(url, method = 'GET', remoteAddress = '192.168.10.19', host = '192.168.10.8:4173') {
    const req = { url, method, headers: { host }, socket: { remoteAddress } }
    const res = {}
    respond(req, {
      writeHead(status, headers) {
        Object.assign(res, { status, headers })
      },
      end(body) {
        res.body = body
      },
    })
    return res
  }
  assert.equal(request('/?preview').body, data)
  const head = request('/index.html', 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.headers['Content-Length'], data.length)
  assert.equal(head.body, undefined)
  assert.equal(request('/src/main.js').status, 404)
  assert.equal(request('/fleet/vector.glb').status, 404)
  files.set('/fleet/vector.glb', { data, mime: 'text/html' })
  assert.equal(request('/fleet/vector.glb').body, data)
  assert.equal(request('/play/Flyby-source.zip').status, 404)
  assert.equal(request('/fleet/vector.glb', 'GET', '192.168.11.7').status, 403)
  assert.equal(request('/', 'POST').status, 405)
  assert.equal(request('/', 'GET', '192.168.11.7').status, 403)
  assert.equal(request('/', 'GET', '192.168.10.19', 'unrelated.example').status, 403)
})
