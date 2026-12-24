import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('the built Vercel function serves the API independently of the Render process', async () => {
  const dir = new URL('../.vercel/output/services/server/functions/index.func/', import.meta.url)
  const config = JSON.parse(await readFile(new URL('.vc-config.json', dir), 'utf8'))
  assert.match(config.handler, /\/src\/vercel\.m?js$/, 'Expected the API bundle, not the Render startup script')
  const { default: gateway } = await import(new URL(config.handler, dir))
  const original = process.env.GAME_SERVER_URL
  try {
    delete process.env.GAME_SERVER_URL
    const health = await gateway.fetch(new Request('https://nightfall.example/api/health'))
    assert.equal(health.status, 503)
    assert.match((await health.json()).error, /GAME_SERVER_URL/)
  } finally {
    if (original !== undefined) process.env.GAME_SERVER_URL = original
  }
})
