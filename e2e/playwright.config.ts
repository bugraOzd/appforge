import { defineConfig, devices } from '@playwright/test'

/** Not the ports of `docker compose up`, so that both can run at the same time. */
const WEB_PORT = 5300
const DEMO_PORT = 5301
const API_PORT = 3100
const WEB_ORIGIN = `http://localhost:${WEB_PORT}`

/** The build for GitHub Pages: without accounts, under the path of the repository. */
export const DEMO_URL = `http://localhost:${DEMO_PORT}/appforge/`

/**
 * Set to an image of the target `web-production` to test that one, with its Content-Security-Policy,
 * instead of the dev server. The container has to reach the API at API_HOST, for example
 * 172.17.0.1:3100 on Linux or host.docker.internal:3100 with Docker Desktop.
 */
export const WEB_IMAGE = process.env.WEB_IMAGE

/**
 * Runs the editor against the real API, with the containers `postgres-test` and `mailpit-test`.
 * The API must be built first (`npm run build:api`).
 */
export default defineConfig({
  testDir: 'tests',
  // The rate limits of the API are on, and all tests share one IP: 10 logins per minute. A retry
  // would use them up.
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  outputDir: '../test-results',
  use: { ...devices['Desktop Chrome'], baseURL: WEB_ORIGIN },
  webServer: [
    {
      command: 'node start-api.mjs',
      url: `http://localhost:${API_PORT}/api/health`,
      env: { PORT: String(API_PORT), WEB_ORIGIN },
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    },
    {
      command: WEB_IMAGE
        ? `docker run --rm --publish 127.0.0.1:${WEB_PORT}:8080 --env API_HOST ${WEB_IMAGE}`
        : `npm --prefix .. run dev -- --port ${WEB_PORT} --strictPort`,
      url: WEB_ORIGIN,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
      env: { VITE_ACCOUNTS: 'true', API_PROXY_TARGET: `http://localhost:${API_PORT}` },
      timeout: 120_000,
    },
    {
      command: `npx vite build .. --base=/appforge/ --outDir e2e/.demo && npx vite preview .. --base=/appforge/ --outDir e2e/.demo --port ${DEMO_PORT} --strictPort`,
      url: DEMO_URL,
      timeout: 120_000,
    },
  ],
})
