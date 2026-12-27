import type { Server } from 'node:http';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { inject } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { setupApp } from '../../src/app.setup.js';
import { OAUTH_PROVIDERS, type OAuthProviderConfig } from '../../src/auth/oauth/oauth-provider.js';
import { SeedService } from '../../src/roles/seed.service.js';
import { APP_CONFIG, parseConfig } from '../../src/config/config.js';
import { MAILPIT_SMTP } from './mailpit.js';

export const JWT_SECRET = 'test-only-secret-that-is-long-enough';
export const WEB_ORIGIN = 'https://app.example.com';

const unlimited: ThrottlerStorage = {
  increment: () =>
    Promise.resolve({ totalHits: 1, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 }),
};

interface Options {
  env?: Record<string, string>;
  /** Off by default, because the tests send more logins per minute than a client may. */
  rateLimit?: boolean;
  /** On by default: adds the roles and permissions, like `npm run db:seed`. */
  seed?: boolean;
  controllers?: Type[];
  /** Stand-ins for the providers. Without them, no test can reach the real ones. */
  oauthProviders?: OAuthProviderConfig[];
}

/** Starts the real application against the test database of this run. */
export async function createApp({
  env,
  rateLimit = false,
  seed = true,
  controllers,
  oauthProviders,
}: Options = {}): Promise<INestApplication<Server>> {
  const config = parseConfig({
    NODE_ENV: 'test',
    WEB_ORIGIN,
    DATABASE_URL: inject('databaseUrl'),
    JWT_ACCESS_SECRET: JWT_SECRET,
    ...MAILPIT_SMTP,
    MAIL_FROM: 'no-reply@example.com',
    ...env,
  });
  const builder = Test.createTestingModule({ imports: [AppModule], controllers })
    .overrideProvider(APP_CONFIG)
    .useValue(config);
  if (oauthProviders) builder.overrideProvider(OAUTH_PROVIDERS).useValue(oauthProviders);
  if (!rateLimit) builder.overrideProvider(ThrottlerStorage).useValue(unlimited);

  const app = (await builder.compile()).createNestApplication<INestApplication<Server>>();
  setupApp(app);
  await app.init();
  if (seed) await app.get(SeedService).run();
  return app;
}
