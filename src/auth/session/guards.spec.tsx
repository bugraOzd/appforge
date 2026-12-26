import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { api } from '../api/client';
import { DONE, fakeApi, logInAs, open, UNAUTHORIZED, userWith } from '../testing';
import { HasPermission, RequireLogin, RequirePermission } from './guards';
import { safeReturnUrl } from './return-url';
import { session } from './session';

const routes = [
  {
    path: '/protected',
    element: (
      <RequirePermission permission="users:read">
        <h1>Protected</h1>
      </RequirePermission>
    ),
  },
  {
    path: '/links',
    element: (
      <HasPermission permission="users:read">
        <a href="/secret">secret</a>
      </HasPermission>
    ),
  },
  {
    path: '/mine',
    element: (
      <RequireLogin>
        <h1>Mine</h1>
      </RequireLogin>
    ),
  },
];
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

/** Opens a page while the API gives no lists. Only the page itself matters here. */
const openAs = async (permissions: string[] | null, url: string) => {
  await act(() => logInAs(permissions && userWith(permissions)));
  fakeApi({});
  return open(url, routes);
};

describe('guards', () => {
  // This has to be the first test: the session does not become unknown again.
  it('wait until it is known who is logged in, and say so if the server cannot be reached', async () => {
    open('/mine', routes);
    expect(screen.queryByRole('heading')).toBeNull();
    fakeApi({ 'GET /api/auth/me': 'offline' });
    await act(() => session.start());
    expect(screen.getByRole('alert').textContent).toBe('The server cannot be reached.');
  });

  it.each(['/profile', '/protected?page=2'])('send a guest from %s to the login', async (url) => {
    const { address } = await openAs(null, url);
    expect(address()).toBe(`/login?returnUrl=${encodeURIComponent(url)}`);
  });

  it('refuse a page without the permission, and keep its address', async () => {
    const { address } = await openAs(['audit:read'], '/protected');
    expect(heading()).toBe('No access');
    expect(address()).toBe('/protected');
  });

  it('open a page with the permission', async () => {
    await openAs(['users:read'], '/protected');
    expect(heading()).toBe('Protected');
  });

  it.each(['/login', '/register'])('send a logged-in user away from %s', async (url) => {
    const { address } = await openAs([], url);
    expect(address()).toBe('/');
  });

  it('lead back to the page after a login, but not to another site', async () => {
    expect((await openAs([], '/login?returnUrl=%2Fmine')).address()).toBe('/mine');
    expect((await openAs([], '/login?returnUrl=%2F%2Fevil.example')).address()).toBe('/');
  });

  it('show elements only while the user has the permission', async () => {
    await openAs([], '/links');
    expect(screen.queryByText('secret')).toBeNull();
    await act(() => logInAs(userWith(['users:read'])));
    expect(screen.getByText('secret')).toBeTruthy();
    await act(() => logInAs(null));
    expect(screen.queryByText('secret')).toBeNull();
  });

  it('ask for a login when the session ends on an open page, and say why once', async () => {
    const { address } = await openAs([], '/mine');
    fakeApi({
      'GET /api/things': UNAUTHORIZED,
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': UNAUTHORIZED,
      'GET /api/auth/providers': { status: 200, body: { providers: [] } },
    });
    await act(() => api.get('/api/things').catch(() => undefined));
    expect(address()).toBe('/login?returnUrl=%2Fmine');
    expect(screen.getByRole('status').textContent).toContain('Your session has ended');
    expect(session.getState().endedBy).toBeNull();
  });

  it('do not come back to the page after a logout', async () => {
    const { address } = await openAs([], '/mine');
    fakeApi({
      'POST /api/auth/logout': DONE,
      'GET /api/auth/providers': { status: 200, body: { providers: [] } },
    });
    await act(() => session.logout());
    expect(address()).toBe('/login');
  });
});

describe('safeReturnUrl', () => {
  it.each(['/profile', '/profile?page=2', '/profile#top'])('accepts %s', (url) => {
    expect(safeReturnUrl(url)).toBe(url);
  });

  it.each([
    null,
    '',
    'profile',
    'https://evil.example',
    'javascript:alert(1)',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n\\evil.example',
    '/x/..//evil.example',
    '//',
  ])('replaces %j', (url) => {
    expect(safeReturnUrl(url)).toBe('/');
  });
});
