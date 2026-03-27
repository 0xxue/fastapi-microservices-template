import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    proxy: {
      '/api/smart-money': {
        target: 'http://localhost:8002',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/smart-money/, '/api'),
      },
      '/api/monitor': {
        target: 'http://localhost:8002',
        changeOrigin: true,
      },
      // 主站 API - 连接到主后端 (生产环境是 localhost:8001)
      '/api/main-site': {
        target: 'http://localhost:8001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/main-site/, '/api/v1'),
      },
    },
  },
})
