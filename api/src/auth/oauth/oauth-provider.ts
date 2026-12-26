import type { AppConfig } from '../../config/config.js';
import type { Strategy } from 'passport-oauth2';
import type { FlowStore } from './flow-store.js';

export const OAUTH_PROVIDERS = Symbol('OAUTH_PROVIDERS');

/** What a provider says about the person who logged in. */
export interface OAuthIdentity {
  /** The provider's permanent id of the account. Unlike the email, it never changes hands. */
  id: string;
  /** Null unless the provider states that it has verified the address. */
  verifiedEmail: string | null;
  displayName: string | null;
}

export interface OAuthEndpoints {
  authorizationURL: string;
  tokenURL: string;
  userProfileURL: string;
  /** For providers that return email addresses separately. */
  userEmailURL?: string;
}

export interface OAuthCredentials {
  clientID: string;
  clientSecret: string;
}

export interface OAuthStrategyOptions extends OAuthEndpoints, OAuthCredentials {
  callbackURL: string;
  pkce: true;
  store: FlowStore;
}

export type OAuthVerify = (
  accessToken: string,
  refreshToken: string,
  profile: unknown,
  done: (error: unknown, identity?: OAuthIdentity) => void,
) => void;

/** Implement this and add it to the list in oauth-providers.ts to support another provider. */
export interface OAuthProviderConfig {
  /** Part of the URL (`/api/auth/<name>`) and stored with every linked account. */
  name: string;
  endpoints: OAuthEndpoints;
  /** Null turns the provider off. */
  credentials(config: AppConfig): OAuthCredentials | null;
  createStrategy(options: OAuthStrategyOptions, verify: OAuthVerify): Strategy;
  /** Must throw when the profile has no usable id. */
  toIdentity(profile: unknown): OAuthIdentity;
}

export function credentialsFrom(id?: string, secret?: string): OAuthCredentials | null {
  return id && secret ? { clientID: id, clientSecret: secret } : null;
}
