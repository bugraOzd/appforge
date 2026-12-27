import type { Server } from 'node:http';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { RedactingLogger } from '../src/common/redacting-logger.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createApp, WEB_ORIGIN } from './support/app.js';
import { ApiClient, newEmail, PASSWORD } from './support/client.js';

/** Stands for a route whose author forgot to think about authentication. */
@Controller('undecorated')
class UndecoratedController {
  @Get()
  read(): string {
    return 'reached';
  }

  @Get('broken')
  fail(): never {
    throw new Error('Broken for jane@example.com');
  }
}

describe('request protection', () => {
  let app: INestApplication<Server>;
  let api: ApiClient;

  beforeAll(async () => {
    app = await createApp({ controllers: [UndecoratedController] });
    api = new ApiClient(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('denies a route without @Public() unless there is a session', async () => {
    const { access } = await api.signUp();
    const read = () => request(app.getHttpServer()).get('/api/undecorated');
    await read().expect(401);
    await read().set('Cookie', `access_token=${access}`).expect(200, 'reached');
  });

  it.each([
    'register',
    'login',
    'refresh',
    'logout',
    'verify-email',
    'resend-verification',
    'forgot-password',
    'reset-password',
    'change-password',
  ])('rejects POST %s without the X-Requested-With header', async (path) => {
    await request(app.getHttpServer())
      .post(`/api/auth/${path}`)
      .send({ email: newEmail(), password: PASSWORD })
      .expect(403);
  });

  it('rejects unlinking a provider without the X-Requested-With header', async () => {
    await request(app.getHttpServer()).delete('/api/auth/some-provider').expect(403);
  });

  it('allows only the web origin through CORS', async () => {
    const preflight = (origin: string) =>
      request(app.getHttpServer())
        .options('/api/auth/login')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST');
    for (const origin of [WEB_ORIGIN, 'https://evil.example']) {
      const { headers } = await preflight(origin);
      expect(headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
      expect(headers['access-control-allow-credentials']).toBe('true');
    }
  });

  it.each([
    ['an answer', 'health', 200],
    ['a refusal', 'auth/me', 401],
    ['an unknown route', 'nothing-here', 404],
  ])('sends the security headers with %s', async (_, path, status) => {
    const { headers } = await api.send('get', path).expect(status);
    expect(headers).toMatchObject({
      'cache-control': 'no-store',
      'content-security-policy':
        "default-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'",
      'cross-origin-resource-policy': 'same-origin',
      'referrer-policy': 'no-referrer',
      'strict-transport-security': 'max-age=31536000; includeSubDomains',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
    });
    expect(headers['content-type']).toBe('application/json; charset=utf-8');
    expect(headers).not.toHaveProperty('x-powered-by');
  });

  it('answers an unexpected error without details and logs it without private data', async () => {
    const write = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    app.useLogger(new RedactingLogger());
    try {
      const response = await api.send('get', 'undecorated/broken', await api.signUp());
      expect(response.status).toBe(500);
      expect(response.body).toEqual({ statusCode: 500, message: 'Internal server error' });
      const output = write.mock.calls.map(([chunk]) => String(chunk)).join('');
      expect(output).toContain('Broken for [email]');
      expect(output).not.toContain('jane@example.com');
    } finally {
      write.mockRestore();
      app.useLogger(false);
    }
  });
});

describe('rate limit', () => {
  let app: INestApplication<Server>;
  let api: ApiClient;

  beforeAll(async () => {
    app = await createApp({ rateLimit: true });
    api = new ApiClient(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    'login',
    'register',
    'verify-email',
    'resend-verification',
    'forgot-password',
    'reset-password',
  ])('blocks the 11th %s within a minute', async (path) => {
    // Rejected bodies count too, and keep this test free of password hashing.
    for (let attempt = 0; attempt < 10; attempt++) await api.post(path, {}).expect(400);
    await api.post(path, {}).expect(429);
  });

  it('blocks the 11th password change within a minute, with or without a session', async () => {
    for (let attempt = 0; attempt < 10; attempt++) await api.post('change-password').expect(401);
    await api.post('change-password').expect(429);
  });

  it.each(['some-provider', 'some-provider/callback?code=x'])(
    'blocks the 11th GET %s',
    async (path) => {
      // There is no such provider. The limit is checked before that.
      for (let attempt = 0; attempt < 10; attempt++) await api.get(path).expect(404);
      await api.get(path).expect(429);
    },
  );

  it('ignores X-Forwarded-For, so nobody gets around the limit with it', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 11; attempt++) {
      const ip = `203.0.113.${String(attempt)}`;
      statuses.push((await api.post('login', {}).set('X-Forwarded-For', ip)).status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it('gives other routes a higher limit', async () => {
    for (let attempt = 0; attempt < 11; attempt++) await api.post('logout').expect(204);
  });
});

describe('behind a proxy', () => {
  let app: INestApplication<Server>;
  let api: ApiClient;

  beforeAll(async () => {
    app = await createApp({ rateLimit: true, env: { TRUST_PROXY_HOPS: '2' } });
    api = new ApiClient(app);
  });

  afterAll(async () => {
    await app.close();
  });

  /** The last two addresses come from the proxies, everything before them from the client. */
  const send = (client: string, invented = '') =>
    api.post('login', {}).set('X-Forwarded-For', `${invented}${client}, 10.0.0.2`);

  it('gives every client its own limit, which an invented address does not reset', async () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      await send('203.0.113.1', `198.51.100.${String(attempt)}, `).expect(400);
    }
    await send('203.0.113.1', '198.51.100.99, ').expect(429);
    await send('203.0.113.2').expect(400);
  });

  it('writes the address of the client to the audit log', async () => {
    const forwarded = '198.51.100.1, 203.0.113.3, 10.0.0.2';
    await api.login(newEmail()).set('X-Forwarded-For', forwarded).expect(401);
    // No other test uses this address.
    const where = { event: 'login_failure', ip: '203.0.113.3' };
    expect(await app.get(PrismaService).auditLog.count({ where })).toBe(1);
  });
});
