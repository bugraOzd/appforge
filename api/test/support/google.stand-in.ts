import { google } from '../../src/auth/oauth/google.provider.js';
import type { ProviderStandIn } from './oauth-server.js';

export const googleStandIn: ProviderStandIn = {
  provider: google,
  env: { GOOGLE_CLIENT_ID: 'google-id', GOOGLE_CLIENT_SECRET: 'google-test-secret' },
  loginPage: 'https://accounts.google.com/o/oauth2/v2/auth',
  scope: 'openid email profile',
  paths: { userProfileURL: '/google/userinfo' },
  answers: {
    '/google/userinfo': ({ id, email, verified, name }) => ({
      sub: String(id),
      email,
      email_verified: verified,
      name: name ?? undefined,
    }),
  },
};
