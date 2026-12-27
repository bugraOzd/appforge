import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ACCESS_COOKIE } from '../auth/auth-cookies.js';
import { CSRF_HEADER, needsCsrfHeader } from '../auth/csrf.guard.js';
import { API_PREFIX } from '../common/api-prefix.js';

const DOCS_PATH = `/${API_PREFIX}/docs`;

type PathItem = OpenAPIObject['paths'][string];
type Operation = NonNullable<PathItem['get']>;

const DESCRIPTION = `
To try the routes that need a session, send \`POST /api/auth/login\` from this page. The browser
keeps the cookies and sends them with every further request. If you are logged in to the web app on
the same host, you are logged in here too. The page cannot show or set the cookies, so there is
nothing to enter under "Authorize".

Requests from this page are real: they change data and send mails.

Every route except \`GET /api/health\` answers 429 after too many requests.
`;

/**
 * The only pages the API serves. Swagger UI adds style elements and inline images, but runs no
 * inline script, so scripts stay limited to its own files.
 */
const pageHeaders = helmet.contentSecurityPolicy({
  useDefaults: false,
  directives: {
    defaultSrc: ["'none'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    baseUri: ["'none'"],
    formAction: ["'none'"],
    frameAncestors: ["'none'"],
  },
});

const errorResponse = (description: string) => ({
  description,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['statusCode', 'message'],
        properties: {
          statusCode: { type: 'integer' },
          message: {
            description: 'A list if the request was not valid, one entry for each problem',
            oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
          },
          error: { type: 'string' },
        },
      },
    },
  },
});

/** Adds what the global guards and the validation do, so that no route has to repeat it. */
function addCommonParts(method: string, operation: Operation): void {
  const responses: Record<string, unknown> = {};
  if (operation.requestBody || operation.parameters?.length) {
    responses['400'] = errorResponse('The request is not valid');
  }
  if (!operation.security) responses['401'] = errorResponse('There is no valid session');
  if (needsCsrfHeader(method)) {
    responses['403'] = errorResponse(`The ${CSRF_HEADER} header is missing`);
    operation.parameters = [
      ...(operation.parameters ?? []),
      {
        name: CSRF_HEADER,
        in: 'header',
        required: true,
        description: 'Any value. Protects against requests from other sites',
        schema: { type: 'string', default: 'api-docs' },
      },
    ];
  }
  for (const [status, response] of Object.entries(operation.responses)) {
    // What a route says about itself wins. It only gives the reason, because all errors look alike.
    responses[status] =
      status >= '400' ? errorResponse((response as { description: string }).description) : response;
  }
  operation.responses = responses as Operation['responses'];
}

export function createApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('AppForge API')
    .setDescription(DESCRIPTION)
    .setVersion('0.0.0')
    .addSecurity('session', {
      type: 'apiKey',
      in: 'cookie',
      name: ACCESS_COOKIE,
      description: 'Set by the login. There is nothing to enter here.',
    })
    // The default, like in the auth guard. @Public() opts a route out.
    .addSecurityRequirements('session')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  for (const path of Object.values(document.paths)) {
    for (const [method, operation] of Object.entries(path) as [string, Operation][]) {
      addCommonParts(method.toUpperCase(), operation);
    }
  }
  return document;
}

/**
 * Serves the docs at /api/docs and the OpenAPI document at /api/docs-json. These routes do not
 * pass the guards, so they need no session and have no rate limit.
 */
export function setupApiDocs(app: INestApplication): void {
  app.use(DOCS_PATH, pageHeaders);
  // Created on the first visit, so that the docs do not slow down the start.
  SwaggerModule.setup(DOCS_PATH, app, () => createApiDocument(app), {
    raw: ['json'],
    customSiteTitle: 'AppForge API',
    // Otherwise Swagger UI sends the address of the document to validator.swagger.io.
    swaggerOptions: { validatorUrl: null },
  });
}
