import { githubStandIn } from './github.stand-in.js';
import { googleStandIn } from './google.stand-in.js';
import type { ProviderStandIn } from './oauth-server.js';

/** One for every entry in src/auth/oauth/oauth-providers.ts. */
export const realProviders: ProviderStandIn[] = [googleStandIn, githubStandIn];
