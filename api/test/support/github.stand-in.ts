import { github } from '../../src/auth/oauth/github.provider.js';
import type { ProviderStandIn } from './oauth-server.js';

export const githubStandIn: ProviderStandIn = {
  provider: github,
  env: { GITHUB_CLIENT_ID: 'github-id', GITHUB_CLIENT_SECRET: 'github-test-secret' },
  loginPage: 'https://github.com/login/oauth/authorize',
  scope: 'user:email',
  paths: { userProfileURL: '/github/user', userEmailURL: '/github/user/emails' },
  answers: {
    // The public email of the profile has no verified flag and must not be used.
    '/github/user': ({ id, name }) => ({
      id,
      login: 'octocat',
      name,
      email: 'public-profile@example.com',
    }),
    '/github/user/emails': ({ email, verified }) => [
      { email: `other-${email}`, primary: false, verified: true, visibility: null },
      { email, primary: true, verified, visibility: 'private' },
    ],
  },
};
