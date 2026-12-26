import { ApiError, isUnauthorized } from './api-error';

/** Only the own API. A full address would send the header against CSRF to another site. */
export type ApiPath = `/api/${string}`;

interface Options {
  body?: object;
  signal?: AbortSignal;
  /** For requests whose 401 does not mean that the access token has expired. */
  skipRefresh?: boolean;
  /** For requests besides the refresh itself whose answer replaces the refresh token. */
  replacesSession?: boolean;
}

/** Sends requests to the API. The browser handles the cookies, so no token is seen here. */
export const api = {
  get: <T>(path: ApiPath, options?: Options) => request<T>('GET', path, options),
  post: <T>(path: ApiPath, body?: object, options?: Options) =>
    request<T>('POST', path, { ...options, body }),
  put: <T>(path: ApiPath, body: object) => request<T>('PUT', path, { body }),
  patch: <T>(path: ApiPath, body: object) => request<T>('PATCH', path, { body }),
  delete: <T>(path: ApiPath) => request<T>('DELETE', path),
};

let sessionEnded = () => {
  // Replaced by the session, which imports this file.
};

/** Sets what happens when the API refuses to refresh the session. */
export function onSessionEnded(listener: () => void): void {
  sessionEnded = listener;
}

/** After a 401 this refreshes the session and sends the request once more. */
async function request<T>(method: string, path: ApiPath, options: Options = {}): Promise<T> {
  const attempt = () =>
    options.replacesSession
      ? withSessionLock(() => send<T>(method, path, options))
      : send<T>(method, path, options);
  if (options.skipRefresh) return attempt();
  try {
    return await attempt();
  } catch (error) {
    if (!isUnauthorized(error)) throw error;
    if (await refresh()) return attempt();
    sessionEnded();
    throw error;
  }
}

async function send<T>(method: string, path: ApiPath, { body, signal }: Options): Promise<T> {
  // The API requires this header against CSRF.
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (body) headers['Content-Type'] = 'application/json';
  let response: Response;
  let text: string;
  try {
    response = await fetch(path, { method, headers, body: body && JSON.stringify(body), signal });
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, path);
  }
  const answer = parse(text);
  if (!response.ok) throw new ApiError(response.status, path, answer);
  return answer as T;
}

/** Null for no content, and for something else than JSON, such as the error page of a proxy. */
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Runs one task at a time across all tabs. The API takes a refresh token that arrives twice for a
 * stolen one and ends the session, so two tabs must never send the same one.
 */
function withSessionLock<T>(task: () => Promise<T>): Promise<T> {
  // Browsers offer locks only on https and localhost. Without them, tabs are not coordinated.
  if (!('locks' in navigator)) return task();
  return navigator.locks.request('auth-session', task);
}

let running: Promise<boolean> | null = null;

/**
 * Makes sure that the access token is valid. Resolves to false when the session has ended, and
 * rejects when that is unknown, for example because the server cannot be reached.
 */
function refresh(): Promise<boolean> {
  running ??= withSessionLock(async () => {
    // Another tab may have refreshed while this one waited. The cookies cannot be read to find out.
    if (await isAccepted(send('GET', '/api/auth/me', {}))) return true;
    return isAccepted(send('POST', '/api/auth/refresh', {}));
  }).finally(() => {
    running = null;
  });
  return running;
}

async function isAccepted(answer: Promise<unknown>): Promise<boolean> {
  try {
    await answer;
    return true;
  } catch (error) {
    if (isUnauthorized(error)) return false;
    throw error;
  }
}
