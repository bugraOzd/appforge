import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { auditEntryResponseSchema } from '../src/audit/audit.dto.js';
import {
  meResponseSchema,
  messageResponseSchema,
  providersResponseSchema,
  userResponseSchema,
} from '../src/auth/auth.dto.js';
import { pageSchema } from '../src/common/page.dto.js';
import { roleResponseSchema } from '../src/roles/roles.dto.js';
import { userDetailsResponseSchema } from '../src/users/users.dto.js';
import { createApp } from './support/app.js';
import { ApiClient, newEmail, type TestUser } from './support/client.js';
import { EXPECTED_ACCESS } from './support/routes.js';

interface Operation {
  summary?: string;
  security?: object[];
  parameters?: { name: string; in: string; required: boolean; schema: object }[];
  requestBody?: { content: Record<string, { schema: object }> };
  responses: Record<string, { description: string; content?: object }>;
}
interface Document {
  security: object[];
  paths: Record<string, Record<string, Operation>>;
}

describe('API docs', () => {
  let app: INestApplication<Server>;
  let api: ApiClient;
  let document: Document;
  let operations: Record<string, Operation>;

  beforeAll(async () => {
    app = await createApp();
    api = new ApiClient(app);
    document = (await api.send('get', 'docs-json').expect(200)).body as Document;
    operations = Object.fromEntries(
      Object.entries(document.paths).flatMap(([path, methods]) =>
        Object.entries(methods).map(([method, operation]) => [
          `${method.toUpperCase()} ${path.replace('/api', '').replace(/\{(\w+)\}/g, ':$1')}`,
          operation,
        ]),
      ),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('describes every route and nothing else', () => {
    expect(Object.keys(operations).sort()).toEqual(Object.keys(EXPECTED_ACCESS).sort());
  });

  it.each(Object.entries(EXPECTED_ACCESS))('describes who can use %s (%s)', (route, access) => {
    const operation = operations[route];
    expect(document.security).toEqual([{ session: [] }]);
    // An empty requirement means that no session is needed. Without any, the default applies.
    expect(operation?.security).toEqual(access === 'public' ? [{}] : undefined);
    if (access !== 'public') expect(operation?.responses).toHaveProperty('401');
    if (access.includes(':')) expect(operation?.responses['403']?.description).toContain(access);
  });

  it.each(Object.keys(EXPECTED_ACCESS))('says what %s needs and answers', (route) => {
    const { summary, parameters = [], responses = {} } = operations[route] ?? {};
    expect(summary).toBeTruthy();
    expect(Object.keys(responses).some((status) => status < '400')).toBe(true);
    const header = parameters.find(({ name }) => name === 'X-Requested-With');
    if (route.startsWith('GET')) expect(header).toBeUndefined();
    else expect(header).toMatchObject({ in: 'header', required: true });
  });

  it('describes a request with the rules that validate it', () => {
    expect(operations['POST /auth/register']?.requestBody?.content['application/json']).toEqual({
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['email', 'password', 'displayName'],
        properties: {
          email: { type: 'string', example: 'jane@example.com' },
          password: expect.objectContaining({ minLength: 10, maxLength: 128 }) as object,
          displayName: { type: 'string', minLength: 1, maxLength: 100 },
        },
      },
    });
    expect(operations['GET /users']?.parameters).toMatchObject([
      { name: 'page', in: 'query', required: false, schema: { minimum: 1 } },
      { name: 'pageSize', in: 'query', required: false, schema: { maximum: 100 } },
    ]);
  });

  describe('match the real answers', () => {
    let admin: TestUser;

    beforeAll(async () => {
      admin = await api.signUpWithRoles('admin');
    });

    // The schemas are strict, so a field that is missing in the docs fails too.
    it.each<[string, z.ZodType]>([
      ['auth/me', meResponseSchema],
      ['auth/providers', providersResponseSchema],
      ['users', pageSchema(userDetailsResponseSchema)],
      ['roles', roleResponseSchema.array()],
      ['audit', pageSchema(auditEntryResponseSchema)],
    ])('of GET %s', async (path, schema) => {
      const response = await api.send('get', path, admin).expect(200);
      expect(schema.parse(response.body)).toEqual(response.body);
    });

    it('of login and registration', async () => {
      userResponseSchema.parse((await api.login(admin.email).expect(200)).body);
      messageResponseSchema.parse((await api.register(newEmail()).expect(202)).body);
    });
  });

  it('serves the page with its own policy, and scripts only from the API', async () => {
    const { headers, text } = await api.send('get', 'docs').expect(200);
    expect(text).toContain('<title>AppForge API</title>');
    const policy = headers['content-security-policy'];
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'self';");
    expect(policy).toContain("frame-ancestors 'none'");
    // The document itself is an ordinary answer.
    const json = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(json.headers['content-security-policy']).toBe(
      "default-src 'none';base-uri 'none';form-action 'none';frame-ancestors 'none'",
    );
  });
});

it('serves no API docs when they are turned off', async () => {
  const app = await createApp({ seed: false, env: { API_DOCS_ENABLED: 'false' } });
  try {
    for (const path of ['docs', 'docs/', 'docs/swagger-ui-init.js', 'docs-json', 'docs-yaml']) {
      await request(app.getHttpServer()).get(`/api/${path}`).expect(404);
    }
  } finally {
    await app.close();
  }
});
