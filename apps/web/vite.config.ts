import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const services = process.env.npm_lifecycle_event === 'dev:vercel'

export default defineConfig({
  plugins: [react()],
  cacheDir: services ? 'node_modules/.vite-vercel' : undefined,
  // Plain Vite development uses the standalone local room host. Vercel routes
  // /api to its own Node service before a request reaches the web service.
  server: {
    port: services && process.env.PORT ? Number(process.env.PORT) : 5173,
    proxy: services ? undefined : {
      '/api/': {
        target: 'http://127.0.0.1:2567',
        ws: true,
        rewrite: path => path.slice('/api'.length),
      },
    },
  },
  optimizeDeps: { include: ['three','@react-three/fiber','@react-three/drei','three/addons/utils/SkeletonUtils.js','three/addons/utils/BufferGeometryUtils.js'] },
  build: { license: { fileName: 'licenses.md' } },
})
