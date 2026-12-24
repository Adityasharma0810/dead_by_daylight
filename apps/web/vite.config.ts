import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: { include: ['three','@react-three/fiber','@react-three/drei','three/addons/utils/SkeletonUtils.js','three/addons/utils/BufferGeometryUtils.js'] },
  build: { license: { fileName: 'licenses.md' } },
})
