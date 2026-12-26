import { useApi } from '../api/use-api';

const LABELS: Partial<Record<string, string>> = { google: 'Google', github: 'GitHub' };

/** A provider without an entry above still works and is shown with its technical name. */
export const providerLabel = (name: string): string => LABELS[name] ?? name;

/** The login providers that are turned on in the API. Empty while loading or after an error. */
export function useProviders(): string[] {
  return useApi<{ providers: string[] }>('/api/auth/providers').data?.providers ?? [];
}
