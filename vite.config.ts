import { defineConfig } from 'vite'
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 850, rolldownOptions: { input: ['index.html', 'hangar.html'] } },
  server: { host: '0.0.0.0', port: 3000 },
})
