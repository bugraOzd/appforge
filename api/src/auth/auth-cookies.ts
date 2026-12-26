import { Inject, Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { API_PREFIX } from '../common/api-prefix.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import type { SessionTokens } from './auth.service.js';
import { REFRESH_LIFETIME_MS } from './refresh-token.service.js';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

const ACCESS_PATH = `/${API_PREFIX}`;
const REFRESH_PATH = `/${API_PREFIX}/auth/refresh`;

export function readCookie(request: Request, name: string): string | null {
  const value = (request.cookies as Record<string, unknown> | undefined)?.[name];
  // cookie-parser turns values that start with "j:" into objects.
  return typeof value === 'string' && value !== '' ? value : null;
}

@Injectable()
export class AuthCookies {
  private readonly base: CookieOptions;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.base = { httpOnly: true, secure: config.COOKIE_SECURE, sameSite: 'lax' };
  }

  set(response: Response, { accessToken, refreshToken }: SessionTokens): void {
    // The access cookie outlives the 15-minute token inside it, so that logout can still read
    // which token family to revoke. The guard checks the expiry of the token, not of the cookie.
    const base = { ...this.base, maxAge: REFRESH_LIFETIME_MS };
    response.cookie(ACCESS_COOKIE, accessToken, { ...base, path: ACCESS_PATH });
    response.cookie(REFRESH_COOKIE, refreshToken, { ...base, path: REFRESH_PATH });
  }

  clear(response: Response): void {
    response.clearCookie(ACCESS_COOKIE, { ...this.base, path: ACCESS_PATH });
    response.clearCookie(REFRESH_COOKIE, { ...this.base, path: REFRESH_PATH });
  }
}
