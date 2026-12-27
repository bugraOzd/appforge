import { Strategy } from 'passport-oauth2';
import { z } from 'zod';
import {
  type OAuthProviderConfig,
  type OAuthStrategyOptions,
  type OAuthVerify,
} from '../../src/auth/oauth/oauth-provider.js';
import type { ProviderStandIn } from './oauth-server.js';

/*
 * Two providers that exist only here, for the tests of what all providers have in common. Those
 * tests then do not depend on which real providers are built in.
 */

const profileSchema = z.object({
  id: z.number(),
  email: z.string(),
  verified: z.boolean(),
  name: z.string().nullable(),
});

class TestStrategy extends Strategy {
  private readonly profileUrl: string;

  constructor(options: OAuthStrategyOptions, verify: OAuthVerify) {
    super({ ...options, scope: ['profile'] }, verify);
    this.profileUrl = options.userProfileURL;
    this._oauth2.useAuthorizationHeaderforGET(true);
  }

  override userProfile(accessToken: string, done: (error?: unknown, profile?: unknown) => void) {
    this._oauth2.get(this.profileUrl, accessToken, (error, body) => {
      // Null on success, although the types do not say so.
      if ((error as unknown) !== null) {
        done(new Error('The profile could not be read'));
        return;
      }
      try {
        done(null, JSON.parse(String(body)));
      } catch {
        done(new Error('The profile is not JSON'));
      }
    });
  }
}

function testProvider(name: string): ProviderStandIn & { provider: OAuthProviderConfig } {
  const loginPage = `https://${name}.example/authorize`;
  return {
    provider: {
      name,
      endpoints: {
        authorizationURL: loginPage,
        tokenURL: `https://${name}.example/token`,
        userProfileURL: `https://${name}.example/profile`,
      },
      credentials: () => ({ clientID: `${name}-id`, clientSecret: `${name}-test-secret` }),
      createStrategy: (options, verify) => new TestStrategy(options, verify),
      toIdentity: (profile) => {
        const { id, email, verified, name } = profileSchema.parse(profile);
        return { id: String(id), verifiedEmail: verified ? email : null, displayName: name };
      },
    },
    env: {},
    loginPage,
    scope: 'profile',
    paths: { userProfileURL: `/${name}/profile` },
    answers: { [`/${name}/profile`]: (person) => person },
  };
}

export const testProviders = [testProvider('acme'), testProvider('globex')];
