import { createEndpoint, createRouter, defineRoom, defineServer, matchMaker } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import { PROTOCOL, ROOM, type Health } from '@nightfall/shared'
import { PrivateRoom } from './PrivateRoom.js'

const localOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173']

export function createGameServer(origins = process.env.WEB_ORIGINS?.split(',') ?? localOrigins) {
  const allowed = new Set(origins.map(origin => new URL(origin.trim()).origin))
  function checkOrigin(request: Request) {
    const origin = request.headers.get('origin')
    // Non-browser SDK clients can omit Origin. Invitation checks are independent.
    if (origin && !allowed.has(origin)) return new Response('Origin denied', { status: 403 })
  }

  matchMaker.controller.exposedMethods = ['create', 'joinById', 'reconnect']
  matchMaker.controller.standardHttpStatus = true
  matchMaker.controller.getCorsHeaders = headers => {
    const origin = headers.get('origin') ?? ''
    return { 'Access-Control-Allow-Origin': allowed.has(origin) ? origin : 'null', Vary: 'Origin' }
  }

  // A service-wide ceiling for this private group. No trust in forwarded IP headers.
  let starts = Date.now()
  let attempts = 0
  const routes = createRouter({
    health: createEndpoint('/health', { method: 'GET' }, async () => {
      const health: Health = { service: ROOM, status: 'online', protocol: PROTOCOL }
      return Response.json(health, { headers: { 'Cache-Control': 'no-store' } })
    }),
  }, {
    onRequest(request) {
      const denied = checkOrigin(request)
      if (denied) return denied
      if (request.method !== 'POST') return
      if (Date.now() - starts >= 60_000) {
        starts = Date.now()
        attempts = 0
      }
      if (++attempts > 120) return Response.json({ code: 429, error: 'Try again shortly' }, { status: 429 })
      if (Number(request.headers.get('content-length')) > 2048) return new Response(null, { status: 413 })
    },
  })

  return defineServer({
    greet: false,
    transport: new WebSocketTransport({
      beforeUpgrade: checkOrigin,
      maxPayload: 4096,
      perMessageDeflate: false,
    }),
    routes,
    rooms: { [ROOM]: defineRoom(PrivateRoom) },
  })
}
