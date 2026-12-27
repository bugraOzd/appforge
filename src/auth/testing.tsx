import { cleanup, render } from '@testing-library/react';
import { MemoryRouter, type RouteObject, useLocation, useRoutes } from 'react-router';
import { vi } from 'vitest';
import type { Me } from './api/models';
import { authRoutes } from './routes';
import { session } from './session/session';

/** An answer of the API, or 'offline' for none. */
type Answer = { status: number; body?: unknown } | 'offline';

export const UNAUTHORIZED: Answer = { status: 401, body: { message: 'Unauthorized' } };
export const DONE: Answer = { status: 204 };

export const userWith = (permissions: string[]): Me => ({
  id: '1',
  email: 'ada@example.com',
  displayName: 'Ada',
  emailVerified: true,
  hasPassword: true,
  linkedProviders: [],
  permissions,
});

/**
 * Stands in for the API. Each route gives its answers in order, and the last one again and again.
 * Returns the requests that were sent.
 */
export function fakeApi(routes: Record<string, Answer | Answer[]>) {
  const sent: { route: string; body: unknown; headers: Headers }[] = [];
  const answers = new Map(Object.entries(routes).map(([route, list]) => [route, [list].flat()]));
  vi.stubGlobal('fetch', (path: string, { method = 'GET', body, headers }: RequestInit) => {
    const route = `${method} ${path}`;
    sent.push({
      route,
      body: typeof body === 'string' ? JSON.parse(body) : undefined,
      headers: new Headers(headers),
    });
    const list = answers.get(route) ?? [];
    const answer = list.length > 1 ? list.shift() : list[0];
    if (!answer) return Promise.reject(new Error(`No answer for ${route}`));
    if (answer === 'offline') return Promise.reject(new TypeError('Failed to fetch'));
    const text = answer.body === undefined ? null : JSON.stringify(answer.body);
    return Promise.resolve(new Response(text, { status: answer.status }));
  });
  return sent;
}

/** Sets who is logged in. Null for a guest. */
export async function logInAs(user: Me | null) {
  fakeApi({
    'GET /api/auth/me': user ? { status: 200, body: user } : UNAUTHORIZED,
    'POST /api/auth/refresh': UNAUTHORIZED,
  });
  await session.recheck();
  session.forgetEnd();
}

/** Opens a page of this folder. `address()` is where the app is now. */
export function open(url: string, extraRoutes: RouteObject[] = []) {
  let address = '';
  function Routes() {
    const { pathname, search, hash } = useLocation();
    address = pathname + search + hash;
    return useRoutes([{ path: '/', element: <h1>Start page</h1> }, ...extraRoutes, ...authRoutes]);
  }
  cleanup();
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes />
    </MemoryRouter>,
  );
  return { address: () => address };
}
