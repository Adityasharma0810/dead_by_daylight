import { randomInt } from 'node:crypto'
import { Room, ServerError, type Client } from '@colyseus/core'
import { schema, t } from '@colyseus/schema'
import {
  CODE_ALPHABET, CODE_LENGTH, MAX_PLAYERS, PROTOCOL, RECONNECT_SECONDS,
  canStartMatch, durations, killers, layouts, messages, normalizeName, validName, validPin,
  type Entry, type Killer, type Role,
} from '@nightfall/shared'
import { Match } from './Match.js'

const Member = schema({
  id: t.string(),
  name: t.string(),
  role: t.string(),
  connected: t.boolean().default(true),
  ready: t.boolean().default(false),
  loaded: t.boolean().default(false),
}, 'Member')

const Party = schema({
  host: t.string().default(''),
  protected: t.boolean().default(false),
  phase: t.string().default('lobby'),
  killer: t.string().default('warden'),
  minutes: t.uint8().default(9),
  layout: t.uint8().default(0),
  results: t.string().default(''),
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
  override maxMessagesPerSecond = 50
  override state = new Party()
  private pin = ''
  private closing = false
  private match?: Match
  private elapsed = 0
  private ticks = 0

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

    this.onMessage(messages.configure, (client, options: unknown) => {
      if (this.state.phase !== 'lobby' || !options || typeof options !== 'object') return
      const host = client.sessionId === this.state.host
      if ('killer' in options && (host || this.state.players.get(client.sessionId)?.role === 'killer')
        && typeof options.killer === 'string' && Object.hasOwn(killers,options.killer)) {
        this.state.killer = options.killer
      } else if (host && 'minutes' in options && typeof options.minutes === 'number' && durations.includes(options.minutes)) {
        this.state.minutes = options.minutes
      } else if (host && 'layout' in options && typeof options.layout === 'number' && Number.isInteger(options.layout) && layouts[options.layout]) {
        this.state.layout = options.layout
      } else return
      for (const player of this.state.players.values()) player.ready = false
    })

    this.onMessage(messages.loaded, client => {
      const player = this.state.players.get(client.sessionId)
      if (!player?.connected || this.state.phase !== 'briefing') return
      player.loaded = true
      const players = [...this.state.players.values()]
      if (!players.every(p => p.loaded) || !canStartMatch(players)) return
      this.match = new Match(players.map(p => ({ id:p.id, name:p.name, role:p.role as Role })),
        this.state.killer as Killer, this.state.minutes, this.state.layout, (name,at) => {
          this.broadcast(messages.sound,{name,x:at.x,z:at.z})
        })
      this.state.phase = 'countdown'
      this.ticks = this.elapsed = 0
    })
    this.onMessage(messages.move, (client, data: unknown) => this.match?.move(client.sessionId,data))
    this.onMessage(messages.action, (client, data: unknown) => this.match?.action(client.sessionId,data))
    this.setSimulationInterval(ms => this.advance(ms),1000/30)
    this.onMessage(messages.returnToLobby, client => {
      if (client.sessionId === this.state.host && ['briefing','results'].includes(this.state.phase)) this.returnToLobby()
    })
  }

  private advance(ms: number) {
    const match = this.match
    if (!match || this.state.phase === 'results') return
    match.paused = [...this.state.players.values()].some(p => !p.connected)
    this.elapsed += Math.min(ms,150)
    const previous = this.ticks
    while (this.elapsed >= 1000/30) {
      this.elapsed -= 1000/30
      match.step(1/30)
      this.ticks++
    }
    if (match.result) {
      this.state.results = JSON.stringify(match.result)
      this.state.phase = 'results'
      match.dispose()
      this.match = undefined
      return
    }
    if (!match.countdown) this.state.phase = 'playing'
    if (Math.floor(this.ticks/2) !== Math.floor(previous/2)) {
      for (const client of this.clients) {
        if (match.actors.has(client.sessionId)) client.send(messages.frame,{...match.frame(client.sessionId),tick:this.ticks})
      }
    }
  }

  private returnToLobby() {
    if (this.state.phase === 'lobby') return
    this.state.phase = 'lobby'
    this.state.results = ''
    for (const player of this.state.players.values()) player.ready = player.loaded = false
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
    if (this.state.phase === 'briefing') this.returnToLobby()
    this.match?.disconnect(client.sessionId)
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
    if (this.state.phase === 'briefing') this.returnToLobby()
    this.match?.depart(client.sessionId)
    players.delete(departed.id)
    const remaining = Array.from(players.values())
    const next = remaining.find(player => player.connected) ?? remaining[0]
    if (!next) return
    if (this.state.host === departed.id) this.state.host = next.id
    if (departed.role === 'killer') this.assignKiller(next.id)
  }

  override onDispose() {
    this.match?.dispose()
    codes.delete(this.roomId)
  }
}
