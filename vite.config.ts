import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // 개발 중 CORS와 쿠키 문제를 피하려고 api 요청을 백엔드로 프록시
    proxy: { '/api': { target: 'https://api.triplej.cloud', changeOrigin: true } },
  },
})
