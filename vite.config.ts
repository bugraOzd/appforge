import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/ and https://vitest.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Only the build with accounts sends requests there. Through this address, because the login
    // cookies need the editor and the API on one origin.
    proxy: { '/api/': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:3000' } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // api/ has its own Vitest setup, and e2e/ runs in Playwright.
    exclude: [...configDefaults.exclude, 'api/**', 'e2e/**'],
  },
})
