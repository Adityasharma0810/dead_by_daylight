import { createServer } from 'node:http'
import { toNodeHandler } from '@colyseus/core'
import { createGameServer } from './server.js'
import gateway from './vercel.js'

// Run a real, isolated room host for "vercel dev" without a Render account.
if (!process.env.GAME_SERVER_URL) {
  const origins = process.env.WEB_ORIGINS ?? 'http://localhost:3000,http://127.0.0.1:3000'
  const game = createGameServer(origins.split(','))
  await game.listen(0, '127.0.0.1')
  const address = game.transport.server?.address()
  if (!address || typeof address === 'string') throw new Error('Room server did not bind to TCP')
  process.env.GAME_SERVER_URL = 'http://127.0.0.1:' + address.port
}

createServer(toNodeHandler(gateway.fetch)).listen(Number(process.env.PORT))
