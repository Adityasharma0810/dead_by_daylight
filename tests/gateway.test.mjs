import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { toNodeHandler } from '@colyseus/core'
import { ColyseusSDK } from '@colyseus/sdk'
import { PROTOCOL, ROOM } from '@nightfall/shared'
import { createGameServer } from '../apps/server/dist/server.js'
import gateway from '../apps/server/dist/vercel.js'

const api = createServer(toNodeHandler(gateway.fetch))
const origin = 'https://nightfall.example'
const host = createGameServer([origin])
let base, roomURL

before(async () => {
  await host.listen(0, '127.0.0.1')
  roomURL = 'http://127.0.0.1:' + host.transport.server.address().port
  process.env.NODE_ENV = 'test'
  process.env.GAME_SERVER_URL = roomURL
  api.listen(0, '127.0.0.1')
  await once(api, 'listening')
  base = 'http://127.0.0.1:' + api.address().port + '/api'
})

after(async () => {
  api.close()
  await host.gracefullyShutdown(false)
})

test('Vercel API forwards health, reserves seats and sends sockets to the room host', async t => {
  const health = await fetch(base + '/health')
  assert.equal(health.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await health.json(), { service: ROOM, protocol: PROTOCOL, status: 'online' })
  const sdk = new ColyseusSDK(base)
  const entry = { name: 'Nova', pin: '4567', protocol: PROTOCOL }
  const first = await sdk.create(ROOM, entry)
  t.after(() => first.leave())
  await assert.rejects(sdk.joinById(first.roomId, { ...entry, name: 'Rae', pin: '5678' }), { code: 403 })
  const guest = await sdk.joinById(first.roomId, { ...entry, name: 'Rae' })
  t.after(() => guest.leave())
  assert.equal(guest.roomId, first.roomId)
  assert.equal(api.listenerCount('upgrade'), 0)
})

test('gateway preserves origin restrictions and only accepts game routes and small bodies', async () => {
  const denied = await fetch(base + '/health', { headers: { origin: 'https://elsewhere.example' } })
  assert.equal(denied.status, 403)
  assert.equal((await fetch(base + '/__healthcheck')).status, 404)
  assert.equal((await fetch(base + '/matchmake/join/nightfall', { method: 'POST' })).status, 404)
  assert.equal((await fetch(base + '/matchmake/create/nightfall')).status, 405)
  const large = await fetch(base + '/matchmake/create/nightfall', { method: 'POST', body: 'x'.repeat(2049) })
  assert.equal(large.status, 413)
})

test('production fails closed without a secure room host origin', async () => {
  process.env.NODE_ENV = 'production'
  try {
    for (const value of ['', roomURL, 'http://external.example', 'https://external.example/health', 'https://u:p@external.example']) {
      process.env.GAME_SERVER_URL = value
      assert.equal((await fetch(base + '/health')).status, 503)
    }
  } finally {
    process.env.NODE_ENV = 'test'
    process.env.GAME_SERVER_URL = roomURL
  }
})
