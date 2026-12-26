import { github } from './github.provider.js';
import { google } from './google.provider.js';
import type { OAuthProviderConfig } from './oauth-provider.js';

/** Every provider the API knows. Only those with keys in the configuration are turned on. */
export const oauthProviders: OAuthProviderConfig[] = [google, github];
