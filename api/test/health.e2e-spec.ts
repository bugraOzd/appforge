import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { createApp } from './support/app.js';

describe('GET /api/health', () => {
  let app: INestApplication<Server>;

  beforeAll(async () => {
    // Nothing listens on this port: the liveness check must not depend on the database.
    app = await createApp({
      seed: false,
      env: { DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/none' },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns ok without a session or a database', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200, { status: 'ok' });
  });

  it('is not served without the /api prefix', async () => {
    await request(app.getHttpServer()).get('/health').expect(404);
  });
});
