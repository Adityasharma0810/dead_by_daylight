// Vercel handles short HTTP requests. The persistent Colyseus process owns
// every room and accepts the WebSocket directly, even after a reconnect.
const reservation = /^\/api\/matchmake\/(create|joinById|reconnect)\/[A-Za-z0-9_-]+$/
const headers = { 'Cache-Control': 'no-store' }

function failure(status: number, error: string) {
  return Response.json({ code: status, error }, { status, headers })
}

function roomHost() {
  const value = process.env.GAME_SERVER_URL
  if (!value || !URL.canParse(value)) return
  const url = new URL(value)
  if (url.username || url.password || url.href !== url.origin + '/') return
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol === 'https:' || (local && process.env.NODE_ENV !== 'production')) return url
}

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url)
    const health = pathname === '/api/health'
    if (!health && !reservation.test(pathname)) return failure(404, 'Unknown game route')
    if (request.method !== (health ? 'GET' : 'POST')) return failure(405, 'Method not allowed')

    const upstream = roomHost()
    if (!upstream) return failure(503, 'Configure GAME_SERVER_URL on Vercel')

    const forward = new Headers()
    const origin = request.headers.get('origin')
    if (origin) forward.set('origin', origin)
    let body: ArrayBuffer | undefined
    if (!health) {
      if (Number(request.headers.get('content-length')) > 2048) return failure(413, 'Request too large')
      body = await request.arrayBuffer()
      if (body.byteLength > 2048) return failure(413, 'Request too large')
      forward.set('content-type', 'application/json')
    }

    try {
      const response = await fetch(new URL(pathname.slice('/api/'.length), upstream), {
        method: request.method, headers: forward, body, redirect: 'error',
        signal: AbortSignal.timeout(health ? 5500 : 20_000),
      })
      if (response.status === 403 && !response.headers.get('content-type')?.includes('application/json')) {
        return failure(403, 'Origin denied')
      }
      const result = await response.json()
      if (response.ok && !health) {
        // ColyseusSDK uses publicAddress for the socket and retains the
        // protocol (HTTPS -> WSS) of the browser's matchmaking endpoint.
        result.publicAddress = upstream.host
      }
      return Response.json(result, { status: response.status, headers })
    } catch {
      return failure(502, 'Game server unavailable')
    }
  },
}
