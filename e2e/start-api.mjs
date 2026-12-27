// Starts the built API with a new database, which is dropped when Playwright stops this script.
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath, URL } from 'node:url'

const API_DIR = fileURLToPath(new URL('../api', import.meta.url))

const server = process.env.TEST_DATABASE_URL ?? 'postgresql://test:test@127.0.0.1:5433/postgres'
const name = `app_browser_${randomBytes(6).toString('hex')}`
const url = new URL(server)
url.pathname = name

const env = {
  ...process.env,
  NODE_ENV: 'test',
  DATABASE_URL: url.href,
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  COOKIE_SECURE: 'false',
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: '1026',
  MAIL_FROM: 'no-reply@example.com',
  SEED_ADMIN_EMAIL: 'admin@example.com',
  // Shows the buttons. No test follows them, so the providers never see these values.
  GOOGLE_CLIENT_ID: 'browser-test',
  GOOGLE_CLIENT_SECRET: 'browser-test',
  GITHUB_CLIENT_ID: 'browser-test',
  GITHUB_CLIENT_SECRET: 'browser-test',
}

const prisma = (args, options) =>
  execFileSync('../node_modules/.bin/prisma', args, {
    cwd: API_DIR,
    stdio: ['pipe', 'ignore', 'inherit'],
    ...options,
  })

// Also creates the database.
prisma(['migrate', 'deploy'], { env })
execFileSync('node', ['dist/seed.js'], { cwd: API_DIR, env, stdio: 'inherit' })

const api = spawn('node', ['dist/main.js'], { cwd: API_DIR, env, stdio: 'inherit' })
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => api.kill('SIGTERM'))
api.on('exit', (code) => {
  prisma(['db', 'execute', '--stdin'], {
    env: { ...env, DATABASE_URL: server },
    input: `DROP DATABASE "${name}" WITH (FORCE)`,
  })
  process.exit(code ?? 0)
})
