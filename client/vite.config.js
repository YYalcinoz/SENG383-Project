import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // The backend listens on 127.0.0.1 only (server/src/index.js); the address is written
      // out, because "localhost" may resolve to ::1 first. The E2E tests run the backend on
      // another port (e2e/playwright.config.js).
      '/api': process.env.API_URL || 'http://127.0.0.1:3000',
    },
  },
  test: {
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/testUtils.js', 'src/main.jsx'],
      reporter: ['text-summary', 'html', 'json-summary'],
      // NFR-05: branch coverage en az %60 (v1.0 hedefi). Altına düşerse CI kırmızı olur.
      thresholds: { branches: 60 },
    },
  },
})