import { createGameServer } from './server.js'

const port = Number(process.env.PORT ?? 2567)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT')
if (process.env.NODE_ENV === 'production' && !process.env.WEB_ORIGINS) {
  throw new Error('Set WEB_ORIGINS to the frontend origin before starting production.')
}

const host = process.env.HOST ?? (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1')
const server = createGameServer()
await server.listen(port, host)
console.log(`NIGHTFALL listening on ${host}:${port}`)
