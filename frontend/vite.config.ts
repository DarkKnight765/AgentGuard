import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  // Only load the backend port. Keep server credentials out of the browser bundle.
  const { PORT } = loadEnv(mode, '..', 'PORT')
  const target = 'http://127.0.0.1:' + (PORT || '3001')
  return {
    plugins: [react(), tailwind()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    define: {
      __REVISION__: JSON.stringify((process.env.RENDER_GIT_COMMIT || 'local').slice(0, 12)),
    },
    server: {
      fs: { allow: ['.', '../policies'] },
      proxy: {
        '/api': { target, changeOrigin: true },
        '/socket.io': { target, ws: true },
      },
    },
  }
})
