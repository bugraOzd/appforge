import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { CSRF_HEADER } from './auth/csrf.guard.js';
import { API_PREFIX } from './common/api-prefix.js';
import { APP_CONFIG, type AppConfig } from './config/config.js';
import { setupApiDocs } from './docs/api-docs.js';

/**
 * The API only answers with JSON and redirects, so a browser that opens an answer directly may
 * not load, run or frame anything. The API docs have their own policy, and the pages of the web app
 * need one too.
 */
const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  xFrameOptions: { action: 'deny' },
});

/** Answers contain personal data and cookies. No browser or proxy may keep a copy. */
function noStore(_request: Request, response: Response, next: NextFunction): void {
  response.set('Cache-Control', 'no-store');
  next();
}

/** HTTP setup shared by main.ts and the e2e tests, so that the tests cover the real setup. */
export function setupApp(app: INestApplication): void {
  const config = app.get<AppConfig>(APP_CONFIG);
  app.setGlobalPrefix(API_PREFIX);
  // Decides `request.ip`, which the rate limits and audit rows use.
  (app as NestExpressApplication).set('trust proxy', config.TRUST_PROXY_HOPS);
  app.use(securityHeaders);
  app.use(noStore);
  app.enableCors({
    origin: config.WEB_ORIGIN,
    credentials: true,
    allowedHeaders: ['Content-Type', CSRF_HEADER],
  });
  app.use(cookieParser());
  if (config.API_DOCS_ENABLED) setupApiDocs(app);
  app.enableShutdownHooks();
}
