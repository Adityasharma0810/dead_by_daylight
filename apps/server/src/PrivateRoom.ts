import { randomInt } from 'node:crypto'
import { Room, ServerError, type Client } from '@colyseus/core'
import { schema, t } from '@colyseus/schema'
import {
  CODE_ALPHABET, CODE_LENGTH, MAX_PLAYERS, PROTOCOL, RECONNECT_SECONDS,
  canStartMatch, messages, normalizeName, validName, validPin, type Entry,
} from '@nightfall/shared'

const Member = schema({
  id: t.string(),
  name: t.string(),
  role: t.string(),
  connected: t.boolean().default(true),
  ready: t.boolean().default(false),
}, 'Member')

const Party = schema({
  host: t.string().default(''),
  protected: t.boolean().default(false),
  phase: t.string().default('lobby'),
  players: t.map(Member),
}, 'Party')

// One process owns all live rooms. Reserve synchronously before any asynchronous work.
const codes = new Set<string>()

function reserveCode() {
  let code: string
  do {
    code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
  } while (codes.has(code))
  codes.add(code)
  return code
}

function parseEntry(input: unknown): Entry {
  if (!input || typeof input !== 'object' || !('protocol' in input) || input.protocol !== PROTOCOL) {
    throw new ServerError(409, 'Client version mismatch')
  }
  const name = 'name' in input && typeof input.name === 'string' ? normalizeName(input.name) : ''
  const pin = 'pin' in input ? input.pin : ''
  if (!validName(name) || typeof pin !== 'string' || !validPin(pin)) {
    throw new ServerError(400, 'Check your name and PIN')
  }
  return { name, pin, protocol: PROTOCOL }
}

export class PrivateRoom extends Room<{ state: InstanceType<typeof Party> }> {
  override maxClients = MAX_PLAYERS
  override maxMessagesPerSecond = 12
  override state = new Party()
  private pin = ''
  private closing = false

  override async onCreate(options: unknown) {
    this.pin = parseEntry(options).pin ?? ''
    this.state.protected = Boolean(this.pin)
    this.roomId = reserveCode()
    await this.setPrivate(true)

    this.onMessage(messages.ready, (client, ready: unknown) => {
      if (this.state.phase !== 'lobby') return
      const player = this.state.players.get(client.sessionId)
      if (player?.connected && typeof ready === 'boolean') player.ready = ready
    })

    this.onMessage(messages.assign, (client, id: unknown) => {
      if (this.state.phase !== 'lobby' || client.sessionId !== this.state.host || typeof id !== 'string') return
      const next = this.state.players.get(id)
      if (!next?.connected || next.role === 'killer') return
      this.assignKiller(id)
    })

    this.onMessage(messages.start, client => {
      if (client.sessionId !== this.state.host || this.state.phase !== 'lobby') return
      if (canStartMatch([...this.state.players.values()])) this.state.phase = 'briefing'
    })

    this.onMessage(messages.returnToLobby, client => {
      if (client.sessionId === this.state.host) this.returnToLobby()
    })
  }

  private returnToLobby() {
    if (this.state.phase === 'lobby') return
    this.state.phase = 'lobby'
    for (const player of this.state.players.values()) player.ready = false
  }

  private assignKiller(id: string) {
    for (const player of this.state.players.values()) {
      player.role = player.id === id ? 'killer' : 'survivor'
      player.ready = false
    }
  }

  override onAuth(_client: Client, options: unknown) {
    const { name, pin } = parseEntry(options)
    if (pin !== this.pin) throw new ServerError(403, 'Check the room PIN')
    return name
  }

  override onJoin(client: Client) {
    if (this.state.phase !== 'lobby') throw new ServerError(423, 'Match already started')
    const name: string = client.auth
    for (const player of this.state.players.values()) {
      if (player.name.toLowerCase() === name.toLowerCase()) {
        throw new ServerError(422, 'Name already in use')
      }
    }
    const id = client.sessionId
    const first = this.state.players.size === 0
    if (first) this.state.host = id
    this.state.players.set(id, new Member({ id, name, role: first ? 'killer' : 'survivor' }))
  }

  override onDrop(client: Client) {
    const player = this.state.players.get(client.sessionId)
    if (!player || this.closing) return
    this.returnToLobby()
    player.connected = false
    player.ready = false
    // Colyseus calls onLeave when this reservation expires.
    this.allowReconnection(client, RECONNECT_SECONDS)
  }

  override onBeforeShutdown() {
    this.closing = true
    super.onBeforeShutdown()
  }

  override onReconnect(client: Client) {
    const player = this.state.players.get(client.sessionId)
    if (player) player.connected = true
  }

  override onLeave(client: Client) {
    const { players } = this.state
    const departed = players.get(client.sessionId)
    if (!departed) return
    this.returnToLobby()
    players.delete(departed.id)
    const remaining = Array.from(players.values())
    const next = remaining.find(player => player.connected) ?? remaining[0]
    if (!next) return
    if (this.state.host === departed.id) this.state.host = next.id
    if (departed.role === 'killer') this.assignKiller(next.id)
  }

  override onDispose() {
    codes.delete(this.roomId)
  }
}
