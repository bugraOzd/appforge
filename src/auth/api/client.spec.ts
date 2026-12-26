import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Me } from './models';
import { session } from '../session/session';
import { DONE, fakeApi, logInAs, UNAUTHORIZED, userWith } from '../testing';
import { api } from './client';

const USER = userWith([]);
const routesOf = (sent: { route: string }[]) => sent.map(({ route }) => route);
const ok = (body: unknown) => ({ status: 200, body });

describe('api', () => {
  beforeEach(() => logInAs(USER));

  it('adds the header against CSRF', async () => {
    const sent = fakeApi({ 'GET /api/users': ok([]), 'POST /api/users': DONE });
    await api.get('/api/users');
    await api.post('/api/users', { name: 'Ada' });
    expect(sent.map(({ headers }) => headers.has('X-Requested-With'))).toEqual([true, true]);
    expect(sent[1]?.headers.get('Content-Type')).toBe('application/json');
  });

  it('refreshes after a 401 and sends the request again', async () => {
    const sent = fakeApi({
      'GET /api/users': [UNAUTHORIZED, ok(['user'])],
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': DONE,
    });
    expect(await api.get('/api/users')).toEqual(['user']);
    expect(routesOf(sent)).toEqual([
      'GET /api/users',
      'GET /api/auth/me',
      'POST /api/auth/refresh',
      'GET /api/users',
    ]);
  });

  it('retries only once', async () => {
    const sent = fakeApi({
      'GET /api/users': UNAUTHORIZED,
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': DONE,
    });
    await expect(api.get('/api/users')).rejects.toMatchObject({ status: 401 });
    expect(sent).toHaveLength(4);
  });

  it('does not refresh when another tab has done it already', async () => {
    const sent = fakeApi({
      'GET /api/users': [UNAUTHORIZED, ok([])],
      'GET /api/auth/me': ok(USER),
    });
    expect(await api.get('/api/users')).toEqual([]);
    expect(routesOf(sent)).not.toContain('POST /api/auth/refresh');
  });

  it('refreshes once for several requests', async () => {
    const sent = fakeApi({
      'GET /api/users': [UNAUTHORIZED, ok(1)],
      'GET /api/roles': [UNAUTHORIZED, ok(2)],
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': DONE,
    });
    expect(await Promise.all([api.get('/api/users'), api.get('/api/roles')])).toEqual([1, 2]);
    expect(routesOf(sent).filter((route) => route === 'POST /api/auth/refresh')).toHaveLength(1);
  });

  it('refreshes while no other tab does, and changes the password in the same way', async () => {
    const locks: string[] = [];
    vi.stubGlobal('navigator', {
      locks: {
        request: (name: string, task: () => Promise<unknown>) => {
          locks.push(name);
          return task();
        },
      },
    });
    fakeApi({
      'GET /api/users': [UNAUTHORIZED, ok([])],
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': DONE,
      'POST /api/auth/change-password': DONE,
    });
    await api.get('/api/users');
    expect(locks).toEqual(['auth-session']);
    await api.post('/api/auth/change-password', {}, { replacesSession: true });
    expect(locks).toEqual(['auth-session', 'auth-session']);
    vi.unstubAllGlobals();
  });

  it('forgets the user when the session has ended', async () => {
    fakeApi({
      'GET /api/users': UNAUTHORIZED,
      'GET /api/auth/me': UNAUTHORIZED,
      'POST /api/auth/refresh': UNAUTHORIZED,
    });
    await expect(api.get('/api/users')).rejects.toMatchObject({ status: 401 });
    expect(session.getState()).toMatchObject({ user: null, endedBy: 'expiry' });
  });

  it('keeps the user when the refresh fails for another reason', async () => {
    fakeApi({ 'GET /api/users': UNAUTHORIZED, 'GET /api/auth/me': 'offline' });
    await expect(api.get('/api/users')).rejects.toMatchObject({ status: 0 });
    expect(session.getState().user).toEqual<Me>(USER);
  });

  it('does not refresh after a wrong password', async () => {
    const sent = fakeApi({ 'POST /api/auth/login': UNAUTHORIZED });
    const login = session.login({ email: 'a@example.com', password: 'wrong' });
    await expect(login).rejects.toMatchObject({ status: 401 });
    expect(sent).toHaveLength(1);
  });
});
