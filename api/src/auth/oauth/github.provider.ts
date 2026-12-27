import { Strategy } from 'passport-github2';
import { z } from 'zod';
import {
  credentialsFrom,
  type OAuthProviderConfig,
  type OAuthStrategyOptions,
  type OAuthVerify,
} from './oauth-provider.js';

/** GitHub refuses requests without one. */
const USER_AGENT = 'appforge';

const profileSchema = z.object({
  _json: z.object({
    id: z.number().int().positive(),
    login: z.string(),
    name: z.string().nullish(),
  }),
  // With `allRawEmails`, the entries keep the flags that GitHub sends.
  emails: z.array(z.object({ value: z.string(), primary: z.boolean(), verified: z.boolean() })),
});

class GitHubStrategy extends Strategy {
  constructor(options: OAuthStrategyOptions, verify: OAuthVerify) {
    super({ ...options, scope: ['user:email'], allRawEmails: true, userAgent: USER_AGENT }, verify);
    // The strategy parses the email list outside of a try block. Without this check, a response
    // that is not JSON would be an uncaught exception and stop the process.
    const get = this._oauth2.get.bind(this._oauth2);
    this._oauth2.get = (url, accessToken, callback) => {
      get(url, accessToken, (error, body, response) => {
        // Null on success, although the types do not say so.
        const succeeded = (error as unknown) === null;
        if (succeeded && !isJson(body)) callback({ statusCode: 502, data: 'Not JSON' });
        else callback(error, body, response);
      });
    };
  }
}

function isJson(body: unknown): boolean {
  try {
    JSON.parse(String(body));
    return true;
  } catch {
    return false;
  }
}

export const github: OAuthProviderConfig = {
  name: 'github',
  endpoints: {
    authorizationURL: 'https://github.com/login/oauth/authorize',
    tokenURL: 'https://github.com/login/oauth/access_token',
    userProfileURL: 'https://api.github.com/user',
    userEmailURL: 'https://api.github.com/user/emails',
  },
  credentials: (config) => credentialsFrom(config.GITHUB_CLIENT_ID, config.GITHUB_CLIENT_SECRET),
  createStrategy: (options, verify) => new GitHubStrategy(options, verify),
  toIdentity: (profile) => {
    const { _json, emails } = profileSchema.parse(profile);
    // Only the primary address: the others may be old ones that the user no longer watches.
    const primary = emails.find((email) => email.primary);
    return {
      id: String(_json.id),
      verifiedEmail: primary?.verified ? primary.value : null,
      displayName: _json.name ?? _json.login,
    };
  },
};
