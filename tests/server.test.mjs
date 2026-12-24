import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { ColyseusSDK } from '@colyseus/sdk'
import { createGameServer } from '../apps/server/dist/server.js'
import { MAX_PLAYERS, MIN_PLAYERS, PROTOCOL, ROOM, canStartMatch, messages, validCode } from '@nightfall/shared'

const origin = 'https://nightfall.example'
const server = createGameServer([origin])
let url
let sdk
before(async () => {
  await server.listen(0, '127.0.0.1')
  url = 'http://127.0.0.1:' + server.transport.server.address().port
  sdk = new ColyseusSDK(url)
})
after(async () => { await server.gracefullyShutdown(false) })

const entry = (name, pin = '') => ({ name, pin, protocol: PROTOCOL })
async function until(predicate, timeout = 3000) {
  for (let i = 0; i < timeout/20; i++) {
    if (predicate()) return
    await delay(20)
  }
  assert.fail('State did not converge: ' + predicate.toString())
}

test('six real sockets load, enter a hunt, use a power, see results and reset', async t => {
  const host = await sdk.create(ROOM,entry('Hunter'))
  const party = [host]
  t.after(() => Promise.all(party.map(p => p.leave())))
  for(let i=1;i<6;i++)party.push(await sdk.joinById(host.roomId,entry('Runner '+i)))
  const frames = new Map()
  for (const p of party) {
    p.onMessage('frame', frame => frames.set(p,frame))
    p.onMessage('sound', () => {})
  }
  const guest = party[1]
  host.send('configure',{killer:'trapper'})
  host.send('configure',{layout:1})
  host.send('configure',{minutes:6})
  await until(()=>party.every(p=>p.state?.minutes===6 && p.state?.layout===1 && p.state.killer==='trapper'))
  guest.send('configure',{killer:'veil'})
  guest.send('configure',{minutes:12})
  for(const p of party)p.send('ready',true)
  await until(()=>[...host.state.players.values()].every(p=>p.ready))
  assert.equal(host.state.killer,'trapper')
  assert.equal(host.state.minutes,6)
  host.send('start')
  await until(()=>party.every(p=>p.state.phase==='briefing'))
  for(const p of party.slice(1))p.send('loaded')
  await until(()=>[...host.state.players.values()].filter(p=>p.loaded).length===5)
  assert.equal(host.state.phase,'briefing')
  host.send('loaded')
  await until(()=>party.every(p=>frames.get(p)?.countdown>0))
  await until(()=>party.every(p=>p.state.phase==='playing'),6500)
  assert.equal(frames.get(host).required,4)
  assert.equal(frames.get(host).quota,3)
  assert.equal(frames.get(host).open.length,0)
  host.send('action','skill')
  guest.send('move',{x:0,z:1,yaw:0,sprint:true,crouch:false,use:false})
  await until(()=>frames.get(host).traps.length===1 && frames.get(party[5]).actors.find(a=>a.id===guest.sessionId).z<22)
  assert.equal(frames.get(guest).traps.length,0)
  await host.leave()
  party.shift()
  await until(()=>party.every(p=>p.state.phase==='results'))
  assert.equal(JSON.parse(guest.state.results).winner,'survivors')
  assert.equal(guest.state.host,guest.sessionId)
  guest.send('returnToLobby')
  await until(()=>party.every(p=>p.state.phase==='lobby'))
  assert.ok([...guest.state.players.values()].every(p=>!p.ready && !p.loaded))
})

test('HTTP health and browser origin policy', async () => {
  const response = await fetch(url + '/health', { headers: { origin } })
  assert.equal(response.headers.get('access-control-allow-origin'), origin)
  assert.deepEqual(await response.json(), { service: ROOM, protocol: PROTOCOL, status: 'online' })
  const denied = await fetch(url + '/health', { headers: { origin: 'https://unrelated.example' } })
  assert.equal(denied.status, 403)
  await assert.rejects(sdk.join(ROOM, entry('Stranger')))
})

test('only valid invitations enter, PIN stays out of synchronized state', async t => {
  await assert.rejects(sdk.create(ROOM, entry('   ')))
  await assert.rejects(sdk.create(ROOM, entry('Player', 'text')))
  await assert.rejects(sdk.create(ROOM, { name: 'Player' }))
  const host = await sdk.create(ROOM, entry('Host', '8907'))
  t.after(() => host.leave())
  assert.ok(validCode(host.roomId))
  await assert.rejects(sdk.joinById(host.roomId, entry('Wrong', '1234')), { code: 403 })
  await assert.rejects(sdk.joinById(host.roomId, entry(' host ', '8907')), { code: 422 })
  await until(() => host.state?.players?.size === 1)
  assert.ok(host.state.protected)
  assert.ok(!JSON.stringify(host.state.toJSON()).includes('8907'))
})

test('only complete groups of 2–6 with one killer can start', () => {
  assert.equal(MIN_PLAYERS, 2)
  assert.equal(MAX_PLAYERS, 6)
  const killer = { ready: true, connected: true, role: 'killer' }
  const survivor = { ...killer, role: 'survivor' }
  for (let count = 1; count <= 7; count++) {
    const players = [killer, ...Array(count - 1).fill(survivor)]
    assert.equal(canStartMatch(players), count >= 2 && count <= 6)
  }
  assert.equal(canStartMatch([killer, killer]), false)
  assert.equal(canStartMatch([survivor, survivor]), false)
  assert.equal(canStartMatch([killer, { ...survivor, connected: false }]), false)
})

test('only the host can start two ready players and a departure resets the briefing', async t => {
  const host = await sdk.create(ROOM, entry('Host'))
  t.after(() => host.leave())
  host.send(messages.ready, true)
  await until(() => host.state?.players?.get(host.sessionId)?.ready)
  host.send(messages.start)
  // A subsequent ready change can only succeed if the server stayed in the lobby.
  host.send(messages.ready, false)
  await until(() => !host.state.players.get(host.sessionId).ready)
  assert.equal(host.state.phase, 'lobby')
  const guest = await sdk.joinById(host.roomId, entry('Friend'))
  t.after(() => guest.leave())
  host.send(messages.ready, true)
  host.send(messages.start)
  await until(() => guest.state?.players?.get(host.sessionId)?.ready)
  assert.equal(guest.state.phase, 'lobby')
  guest.send(messages.ready, true)
  guest.send(messages.start)
  guest.send(messages.ready, false)
  guest.send(messages.ready, true)
  await until(() => host.state.players.get(guest.sessionId)?.ready)
  assert.equal(host.state.phase, 'lobby')
  host.send(messages.start)
  await until(() => host.state.phase === 'briefing' && guest.state.phase === 'briefing')
  await assert.rejects(sdk.joinById(host.roomId, entry('Late')), { code: 423 })
  await guest.leave()
  await until(() => host.state.players.size === 1)
  assert.equal(host.state.phase, 'lobby')
  assert.equal(host.state.players.get(host.sessionId).ready, false)
})

test('six sockets converge, the owner controls roles and the seventh is denied', async t => {
  const clients = []
  t.after(async () => { await Promise.all(clients.map(room => room.leave())) })
  const host = await sdk.create(ROOM, entry('Kai'))
  clients.push(host)
  await Promise.all(['Remy', 'Sasha', 'Leo', 'Rin', 'Mara'].map(async name => {
    clients.push(await sdk.joinById(host.roomId, { ...entry(name), role: 'killer', ready: true }))
  }))
  await until(() => clients.every(room => room.state?.players?.size === MAX_PLAYERS))
  await assert.rejects(sdk.joinById(host.roomId, entry('Seven')), /locked/)
  const guest = clients[1]
  guest.send(messages.assign, guest.sessionId)
  guest.send(messages.ready, 'false')
  host.send(messages.ready, true)
  await until(() => clients.every(room => room.state.players.get(host.sessionId).ready))
  for (const room of clients) {
    assert.equal(room.state.host, host.sessionId)
    assert.equal(room.state.players.get(host.sessionId).role, 'killer')
    assert.equal(room.state.players.get(guest.sessionId).ready, false)
    assert.equal([...room.state.players.values()].filter(p => p.role === 'killer').length, 1)
  }
  host.send(messages.assign, guest.sessionId)
  await until(() => clients.every(room => room.state.players.get(guest.sessionId).role === 'killer'))
  for (const room of clients) assert.ok([...room.state.players.values()].every(p => !p.ready))
  for (const room of clients) room.send(messages.ready, true)
  await until(() => [...host.state.players.values()].every(player => player.ready))
  host.send(messages.start)
  await until(() => clients.every(room => room.state.phase === 'briefing'))
  await host.leave()
  await until(() => guest.state.players.size === 5)
  assert.ok(guest.state.players.has(guest.state.host))
  assert.notEqual(guest.state.host, host.sessionId)
})

test('rooms are isolated and a reconnection ticket reclaims a single seat', async t => {
  const owner = await sdk.create(ROOM, entry('Host'))
  const other = await sdk.create(ROOM, entry('Other'))
  t.after(() => owner.leave())
  t.after(() => other.leave())
  assert.notEqual(owner.roomId, other.roomId)
  const guest = await sdk.joinById(owner.roomId, entry('Guest'))
  guest.reconnection.enabled = false
  guest.send(messages.ready, true)
  const seat = () => owner.state?.players?.get(guest.sessionId)
  await until(() => seat()?.ready)
  const ticket = guest.reconnectionToken
  await guest.leave(false)
  await until(() => seat()?.connected === false)
  assert.equal(seat().ready, false)
  assert.equal(other.state.players.size, 1)
  const resumed = await sdk.reconnect(ticket)
  t.after(() => resumed.leave())
  assert.equal(resumed.sessionId, guest.sessionId)
  await until(() => seat()?.connected)
  assert.equal(owner.state.players.size, 2)
  assert.notEqual(resumed.reconnectionToken, ticket)
})
