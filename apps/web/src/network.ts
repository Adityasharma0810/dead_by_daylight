import { ColyseusSDK, ErrorCode, type Room } from '@colyseus/sdk'
import { PROTOCOL, ROOM, messages, type Action, type Entry, type Frame, type Input, type Health, type Lobby } from '@nightfall/shared'
import { playCue } from './game/sound'
import { create } from 'zustand'

export type ServerStatus = 'checking' | 'online' | 'offline' | 'incompatible'
interface Session {
  code: string
  id: string
  lobby: Lobby
  reconnecting: boolean
}

interface Network {
  status: ServerStatus
  session: Session | null
  busy: boolean
  error: string
}

// Colyseus auto-decodes its server schema. Copy each patch into immutable React state.
interface WireState { toJSON(): Lobby }
type LiveRoom = Room<unknown, WireState>
const tokenKey = 'nightfall.reconnect'
const defaultUrl = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://127.0.0.1:2567' : ''

function serverUrl() {
  const url = new URL(import.meta.env.VITE_GAME_SERVER_URL || defaultUrl)
  if (url.protocol === 'wss:') url.protocol = 'https:'
  if (url.protocol === 'ws:') url.protocol = 'http:'
  if (url.protocol !== 'https:' && (location.protocol === 'https:' || url.protocol !== 'http:')) {
    throw new Error('Use a secure game server URL.')
  }
  return url.origin
}

export const useNetwork = create<Network>(() => ({
  status: 'checking', session: null, busy: false, error: '',
}))

const update = useNetwork.setState
export const useFrameData = create<{ frame?: Frame }>(() => ({}))
let active: LiveRoom | undefined
let pending = 0

export async function checkServer() {
  try {
    const response = await fetch(serverUrl() + '/health', { signal: AbortSignal.timeout(6000), cache: 'no-store' })
    if (!response.ok) throw new Error()
    const health: Health = await response.json()
    const compatible = health.service === ROOM && health.protocol === PROTOCOL && health.status === 'online'
    update({ status: compatible ? 'online' : 'incompatible' })
  } catch {
    update({ status: 'offline' })
  }
}

function describeFailure(error: unknown) {
  const { code, message } = error as { code?: number, message?: string }
  if (code === ErrorCode.MATCHMAKE_INVALID_ROOM_ID) {
    return message?.includes('locked') ? 'The room is full. All six seats are taken.' : 'Room not found. Check the code with your host.'
  }
  switch (code) {
    case 400: return 'Check your name and PIN.'
    case 403: return 'Incorrect PIN. Check with the host and try again.'
    case 409: return 'Your game is out of date. Refresh to reconnect.'
    case 422: return 'Another player has that name. Try a different one.'
    case 423: return 'The group has already started. Join when they return to the lobby.'
    case 429: return 'Too many attempts. Try again in a minute.'
    default: return 'Could not reach the game server. Check your connection and try again.'
  }
}

function saveTicket(token?: string) {
  try {
    if (token) sessionStorage.setItem(tokenKey, token)
    else sessionStorage.removeItem(tokenKey)
  } catch { /* Browser storage is optional for live sessions. */ }
}

function connect(room: LiveRoom) {
  active = room
  room.reconnection.minUptime = 0
  room.reconnection.maxRetries = 10
  saveTicket(room.reconnectionToken)

  function sync(reconnecting: boolean) {
    if (active !== room || !room.state?.toJSON) return
    const lobby = room.state.toJSON()
    if (!lobby.players?.[room.sessionId]) return
    if (lobby.phase === 'lobby') useFrameData.setState({ frame: undefined })
    update({
      busy: false, status: 'online', error: '',
      session: { id: room.sessionId, code: room.roomId, lobby, reconnecting },
    })
  }

  room.onMessage(messages.frame, (frame: Frame) => {
    if (active === room) useFrameData.setState({frame})
  })
  room.onMessage(messages.sound, cue => {
    if (active !== room) return
    const actor = useFrameData.getState().frame?.actors.find(p => p.id === room.sessionId)
    if (actor) playCue(cue.name,actor,cue)
  })
  room.onStateChange(() => sync(false))
  room.onDrop(() => sync(true))
  room.onReconnect(() => {
    // The SDK rotates its ticket immediately after notifying listeners.
    queueMicrotask(() => {
      if (active === room) saveTicket(room.reconnectionToken)
    })
    sync(false)
  })
  room.onLeave(() => {
    if (active !== room) return
    active = undefined
    useFrameData.setState({frame:undefined})
    saveTicket()
    update({ busy: false, session: null, error: 'Connection lost. Join again with your room code.' })
    void checkServer()
  })
  sync(false)
}

type Request = { ticket: string } | { entry: Entry, code?: string }

export async function enter(request: Request) {
  if (active || useNetwork.getState().busy) return
  const sequence = ++pending
  update({ busy: true, error: '' })
  const timeout = window.setTimeout(() => {
    if (sequence === pending && useNetwork.getState().busy) {
      leave()
      update({ error: 'Connection timed out. Try again once the server is online.' })
      void checkServer()
    }
  }, 25_000)

  try {
    const sdk = new ColyseusSDK(serverUrl())
    const room = 'ticket' in request
      ? await sdk.reconnect<WireState>(request.ticket)
      : request.code
        ? await sdk.joinById<WireState>(request.code, request.entry)
        : await sdk.create<WireState>(ROOM, request.entry)
    if (sequence !== pending) {
      void room.leave()
      return
    }
    connect(room)
    room.onStateChange.once(() => clearTimeout(timeout))
  } catch (error) {
    clearTimeout(timeout)
    if (sequence !== pending) return
    saveTicket()
    update({ busy: false, error: 'ticket' in request ? 'Your seat expired. Join again with the room code.' : describeFailure(error) })
    void checkServer()
  }
}

export function resumeAfterReload() {
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  if (navigation?.type !== 'reload') return
  try {
    const ticket = sessionStorage.getItem(tokenKey)
    if (ticket) void enter({ ticket })
  } catch { /* No per-tab storage. */ }
}

export function leave() {
  ++pending
  const room = active
  active = undefined
  useFrameData.setState({frame:undefined})
  saveTicket()
  update({ busy: false, session: null, error: '' })
  void room?.leave()
}

export function send(...args: ['ready', boolean] | ['assign', string] | ['start'] | ['returnToLobby']
  | ['configure', Partial<Pick<Lobby,'minutes' | 'layout' | 'killer'>>] | ['loaded'] | ['move',Input] | ['action',Action]) {
  if (active && !useNetwork.getState().session?.reconnecting) active.send(args[0], args[1])
}
