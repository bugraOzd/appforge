import { createHash, randomBytes, randomInt } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { OAuthEndpoints, OAuthProviderConfig } from '../../src/auth/oauth/oauth-provider.js';
import { type AppConfig, parseConfig } from '../../src/config/config.js';

/** What the tests need to know about a provider to stand in for it. */
export interface ProviderStandIn {
  provider: OAuthProviderConfig;
  /** The variables that turn it on. */
  env: Record<string, string>;
  /** The real address that the browser is sent to. */
  loginPage: string;
  scope: string;
  /** Where the profile is read from, as paths of the stand-in. */
  paths: Pick<OAuthEndpoints, 'userProfileURL' | 'userEmailURL'>;
  /** What the provider answers at each of these paths. */
  answers: Record<string, (person: Person) => unknown>;
}

export interface Person {
  id: number;
  email: string;
  verified: boolean;
  name: string | null;
}

export const person = (email: string, changes: Partial<Person> = {}): Person => ({
  id: randomInt(1, 2 ** 40),
  email,
  verified: true,
  name: 'Provider Name',
  ...changes,
});

/** Only so that the configuration can be read. */
const REQUIRED_CONFIG = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://localhost/unused',
  JWT_ACCESS_SECRET: 'unused'.repeat(6),
  SMTP_HOST: 'unused',
  SMTP_PORT: '1',
  MAIL_FROM: 'unused',
};

type Fault = 'hang' | 'not-json' | 'error';

/**
 * Stands in for the providers. Their strategies talk to it over HTTP, and it checks what a real
 * provider checks: client secret, redirect URI, PKCE verifier, and that a code is used once.
 */
export class OAuthServer {
  private readonly server: Server = createServer((request, response) => {
    void this.handle(request, response);
  });
  private readonly codes = new Map<string, { person: Person; request: URLSearchParams }>();
  private readonly people = new Map<string, Person>();
  /** Makes one endpoint misbehave. */
  fault: { path: string; kind: Fault } | null = null;
  /** The tokens that were given out. None of them may be stored or logged. */
  readonly accessTokens: string[] = [];

  constructor(private readonly standIns: ProviderStandIn[]) {}

  /** The variables that turn all of the providers on. */
  get env(): Record<string, string> {
    return Object.assign({}, ...this.standIns.map(({ env }) => env)) as Record<string, string>;
  }

  async listen(): Promise<void> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
  }

  async close(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  /** The providers with only the URLs changed. */
  get providers(): OAuthProviderConfig[] {
    const base = `http://127.0.0.1:${String((this.server.address() as AddressInfo).port)}`;
    return this.standIns.map(({ provider, paths }) => ({
      ...provider,
      endpoints: {
        authorizationURL: `${base}/authorize`,
        tokenURL: `${base}/token`,
        userProfileURL: base + paths.userProfileURL,
        ...(paths.userEmailURL && { userEmailURL: base + paths.userEmailURL }),
      },
    }));
  }

  /** What happens when a person agrees on the provider's page: the code for the callback. */
  approve(location: string, person: Person): string {
    const code = randomBytes(16).toString('hex');
    this.codes.set(code, { person, request: new URL(location).searchParams });
    return code;
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    };
    const { fault } = this;
    if (fault && fault.path === request.url) {
      if (fault.kind === 'not-json') response.end('<html>Sorry</html>');
      if (fault.kind === 'error') send(500, { message: 'internal-provider-detail' });
      return;
    }
    if (request.url === '/token') {
      const accessToken = this.exchange(await readForm(request));
      if (accessToken) send(200, { access_token: accessToken, token_type: 'bearer' });
      else send(400, { error: 'invalid_grant', error_description: 'internal-provider-detail' });
      return;
    }
    // Only the header counts, so a token in the URL would make the tests fail.
    const person = this.people.get(request.headers.authorization?.replace('Bearer ', '') ?? '');
    if (!person) {
      send(401, {});
      return;
    }
    const answers = this.standIns.map(({ answers }) => answers[request.url ?? '']);
    const answer = answers.find((candidate) => candidate !== undefined);
    if (answer) send(200, answer(person));
    else send(404, {});
  }

  private exchange(form: URLSearchParams): string | null {
    const code = form.get('code') ?? '';
    const issued = this.codes.get(code);
    this.codes.delete(code);
    if (!issued) return null;
    const { person, request } = issued;
    const clientId = form.get('client_id') ?? '';
    const challenge = createHash('sha256')
      .update(form.get('code_verifier') ?? '')
      .digest('base64url');
    const valid =
      clientId === request.get('client_id') &&
      form.get('client_secret') === this.secretOf(clientId) &&
      form.get('redirect_uri') === request.get('redirect_uri') &&
      request.get('code_challenge_method') === 'S256' &&
      challenge === request.get('code_challenge');
    if (!valid) return null;
    const accessToken = `provider-token-${randomBytes(16).toString('hex')}`;
    this.accessTokens.push(accessToken);
    this.people.set(accessToken, person);
    return accessToken;
  }

  private secretOf(clientId: string): string | undefined {
    const config: AppConfig = parseConfig({ ...REQUIRED_CONFIG, ...this.env });
    return this.standIns
      .map(({ provider }) => provider.credentials(config))
      .find((credentials) => credentials?.clientID === clientId)?.clientSecret;
  }
}

async function readForm(request: IncomingMessage): Promise<URLSearchParams> {
  let body = '';
  for await (const chunk of request) body += String(chunk);
  return new URLSearchParams(body);
}
