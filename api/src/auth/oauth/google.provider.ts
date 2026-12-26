import { Strategy } from 'passport-google-oauth20';
import { z } from 'zod';
import {
  credentialsFrom,
  type OAuthProviderConfig,
  type OAuthStrategyOptions,
  type OAuthVerify,
} from './oauth-provider.js';

const profileSchema = z.object({
  _json: z.object({
    sub: z.string().min(1).max(255),
    email: z.string().optional(),
    email_verified: z.boolean().optional(),
    name: z.string().optional(),
  }),
});

class GoogleStrategy extends Strategy {
  constructor(options: OAuthStrategyOptions, verify: OAuthVerify) {
    super({ ...options, scope: ['openid', 'email', 'profile'] }, verify);
    // The default puts the access token into the URL.
    this._oauth2.useAuthorizationHeaderforGET(true);
  }
}

export const google: OAuthProviderConfig = {
  name: 'google',
  // From https://accounts.google.com/.well-known/openid-configuration. The defaults of the
  // strategy are older URLs.
  endpoints: {
    authorizationURL: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenURL: 'https://oauth2.googleapis.com/token',
    userProfileURL: 'https://openidconnect.googleapis.com/v1/userinfo',
  },
  credentials: (config) => credentialsFrom(config.GOOGLE_CLIENT_ID, config.GOOGLE_CLIENT_SECRET),
  createStrategy: (options, verify) => new GoogleStrategy(options, verify),
  toIdentity: (profile) => {
    const { sub, email, email_verified, name } = profileSchema.parse(profile)._json;
    return {
      id: sub,
      verifiedEmail: email_verified && email ? email : null,
      displayName: name ?? null,
    };
  },
};
