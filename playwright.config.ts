import { defineConfig } from '@playwright/test'

const services = process.env.TEST_SERVICES === '1'
const baseURL = services ? 'http://127.0.0.1:3000' : 'http://127.0.0.1:4174'
const gameURL = 'http://127.0.0.1:2678'
const channel = process.env.TEST_BROWSER

export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  timeout: 55_000,
  workers: 1,
  use: {
    baseURL,
    browserName: channel === 'firefox' ? 'firefox' : 'chromium',
    channel: channel === 'chrome' || channel === 'msedge' ? channel : undefined,
    viewport: { width: 1366, height: 768 },
    screenshot: 'only-on-failure',
  },
  webServer: services ? [] : [
    {
      command: 'node apps/server/dist/index.js',
      env: { NODE_ENV: 'production', PORT: '2678', HOST: '127.0.0.1', WEB_ORIGINS: baseURL },
      url: gameURL + '/health',
    },
    {
      command: 'npm exec -w @nightfall/web -- vite build --outDir dist-test && npm run preview -w @nightfall/web -- --outDir dist-test --host 127.0.0.1 --port 4174',
      env: { VITE_GAME_SERVER_URL: gameURL },
      url: baseURL,
    },
  ],
})
