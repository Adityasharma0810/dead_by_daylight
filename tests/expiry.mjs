import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { test } from 'node:test'
import { ColyseusSDK } from '@colyseus/sdk'
import { PROTOCOL, RECONNECT_SECONDS, ROOM } from '@nightfall/shared'
import { createGameServer } from '../apps/server/dist/server.js'

test('owner reservation expires and the remaining guest becomes host and killer', async t => {
  const server = createGameServer()
  await server.listen(0, '127.0.0.1')
  t.after(() => server.gracefullyShutdown(false))
  const sdk = new ColyseusSDK('http://127.0.0.1:' + server.transport.server.address().port)
  const host = await sdk.create(ROOM, { name: 'Owner', protocol: PROTOCOL })
  const guest = await sdk.joinById(host.roomId, { name: 'Friend', protocol: PROTOCOL })
  await delay(300)
  host.reconnection.enabled = false
  await host.leave(false)
  await delay(1000)
  assert.equal(guest.state.players.get(host.sessionId).connected, false)
  assert.equal(guest.state.players.size, 2)
  await delay(RECONNECT_SECONDS * 1000)
  assert.equal(guest.state.players.size, 1)
  assert.equal(guest.state.host, guest.sessionId)
  assert.equal(guest.state.players.get(guest.sessionId).role, 'killer')
  // This test deliberately leaves a live client during graceful shutdown.
})
