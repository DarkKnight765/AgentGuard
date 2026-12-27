import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // Only load the backend port. Keep server credentials out of the browser bundle.
  const { PORT } = loadEnv(mode, '..', 'PORT')
  const target = 'http://127.0.0.1:' + (PORT || '3001')
  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': { target, changeOrigin: true },
        '/socket.io': { target, ws: true },
      },
    },
  }
})
