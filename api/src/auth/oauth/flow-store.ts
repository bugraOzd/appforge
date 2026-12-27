import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import type { StateStore } from 'passport-oauth2';
import { hashToken } from '../../common/opaque-token.js';
import { readCookie } from '../auth-cookies.js';

export const FLOW_COOKIE = 'oauth_flow';
const LIFETIME_MS = 10 * 60_000;

type Callback<T extends unknown[]> = (error: Error | null, ...result: T) => void;

/**
 * Remembers `state` and the PKCE verifier between the redirect to the provider and the callback.
 * They are kept in a cookie, so the callback only works in the browser that started the login.
 * passport-oauth2 looks at the number of parameters of both methods, so keep the unused ones.
 */
export class FlowStore implements StateStore {
  private readonly cookie: CookieOptions;

  constructor(callbackPath: string, secure: boolean) {
    // Lax cookies are sent when the provider redirects back, because that is a top-level GET.
    this.cookie = { httpOnly: true, secure, sameSite: 'lax', path: callbackPath };
  }

  store(request: Request, ...rest: unknown[]): void;
  store(
    request: Request,
    verifier: string,
    _state: unknown,
    _meta: unknown,
    callback: Callback<[state: string]>,
  ): void {
    const state = randomBytes(32).toString('base64url');
    request.res?.cookie(FLOW_COOKIE, `${state}.${verifier}`, {
      ...this.cookie,
      maxAge: LIFETIME_MS,
    });
    callback(null, state);
  }

  verify(request: Request, state: string, ...rest: unknown[]): void;
  verify(
    request: Request,
    received: string | undefined,
    _meta: unknown,
    callback: Callback<[verifier: string | false]>,
  ): void {
    const [state, verifier] = readCookie(request, FLOW_COOKIE)?.split('.') ?? [];
    const matches = state && verifier && received && equal(state, received);
    callback(null, matches ? verifier : false);
  }

  /** A state is good for one callback. */
  clear(response: Response): void {
    response.clearCookie(FLOW_COOKIE, this.cookie);
  }
}

/** Hashing first gives both sides the same length, which timingSafeEqual needs. */
const equal = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(hashToken(a)), Buffer.from(hashToken(b)));
