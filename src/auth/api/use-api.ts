import { useCallback, useEffect, useState } from 'react';
import { api, type ApiPath } from './client';

export interface ApiResult<T> {
  /** Keeps the previous answer while the next one is loading or after an error. */
  data: T | undefined;
  error: unknown;
  loading: boolean;
  reload: () => void;
}

/** Loads something from the API. Null loads nothing. */
export function useApi<T>(path: ApiPath | null): ApiResult<T> {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: unknown }>({ key: '' });
  const key = `${path ?? ''} ${String(version)}`;

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    api.get<T>(path, { signal }).then(
      (data) => {
        if (!signal.aborted) setResult({ key, data });
      },
      (error: unknown) => {
        if (!signal.aborted) setResult(({ data }) => ({ key, data, error }));
      },
    );
    return () => {
      controller.abort();
    };
  }, [path, key]);

  const loading = path !== null && result.key !== key;
  const reload = useCallback(() => {
    setVersion((previous) => previous + 1);
  }, []);
  return { data: result.data, error: loading ? undefined : result.error, loading, reload };
}
