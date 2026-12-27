import { Inject, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import passport from 'passport';
import { API_PREFIX } from '../../common/api-prefix.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { FlowStore } from './flow-store.js';
import { OAUTH_PROVIDERS, type OAuthIdentity, type OAuthProviderConfig } from './oauth-provider.js';

/** For all calls to the provider together. The OAuth library has no timeout of its own. */
const PROVIDER_TIMEOUT_MS = 10_000;

/** Talks to the providers through Passport. Knows nothing about local accounts. */
@Injectable()
export class OAuthClient {
  // Strategies are registered by name, because Passport then uses a copy for each request. A
  // strategy object passed to authenticate() is shared, and could mix up simultaneous logins.
  private readonly passport = new passport.Passport();
  private readonly stores = new Map<string, FlowStore>();

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    @Inject(OAUTH_PROVIDERS) providers: OAuthProviderConfig[],
  ) {
    for (const provider of providers) {
      const credentials = provider.credentials(config);
      if (!credentials) continue;
      const callbackPath = `/${API_PREFIX}/auth/${provider.name}/callback`;
      const store = new FlowStore(callbackPath, config.COOKIE_SECURE);
      const strategy = provider.createStrategy(
        {
          ...provider.endpoints,
          ...credentials,
          // Not taken from the request: the Host header is chosen by the client.
          callbackURL: config.WEB_ORIGIN + callbackPath,
          pkce: true,
          store,
        },
        // The provider's tokens are dropped here. Only the identity is needed.
        (_accessToken, _refreshToken, profile, done) => {
          done(null, provider.toIdentity(profile));
        },
      );
      this.passport.use(provider.name, strategy);
      this.stores.set(provider.name, store);
    }
  }

  /** The names of the providers that have keys. */
  get enabled(): string[] {
    return [...this.stores.keys()];
  }

  /** Answers the request with a redirect to the provider. */
  redirectToProvider(provider: string, request: Request, response: Response): Promise<void> {
    return new Promise((resolve, reject) => {
      response.once('close', resolve);
      this.authenticate(provider, request, response, (error) => {
        reject(error instanceof Error ? error : new Error('The strategy did not redirect'));
      });
    });
  }

  /** Call this for every callback, so that its state cannot be used again. */
  endFlow(provider: string, response: Response): void {
    this.stores.get(provider)?.clear(response);
  }

  /**
   * Checks the callback and asks the provider who the user is. Returns null when this browser
   * did not start the login, and throws when the provider refuses or cannot be reached.
   */
  async identify(
    provider: string,
    request: Request,
    response: Response,
  ): Promise<OAuthIdentity | null> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await new Promise((resolve, reject) => {
        timer = setTimeout(() => {
          reject(new ProviderTimeoutError());
        }, PROVIDER_TIMEOUT_MS);
        this.authenticate(provider, request, response, (error, identity) => {
          if (error) reject(error instanceof Error ? error : new Error('Unknown provider error'));
          else resolve(identity || null);
        });
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private authenticate(
    provider: string,
    request: Request,
    response: Response,
    done: (error: unknown, identity?: OAuthIdentity | false) => void,
  ): void {
    const handle = this.passport.authenticate(provider, { session: false }, done) as (
      request: Request,
      response: Response,
      next: (error?: unknown) => void,
    ) => void;
    handle(request, response, done);
  }
}

class ProviderTimeoutError extends Error {
  override readonly name = 'ProviderTimeoutError';
}
