import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { oauthProviders } from '../auth/oauth/oauth-providers.js';
import { parseConfig } from './config.js';

const example = parseEnv(
  readFileSync(new URL('../../../.env.example', import.meta.url), 'utf8'),
) as Record<string, string>;

const production = {
  NODE_ENV: 'production',
  WEB_ORIGIN: 'https://app.test',
  DATABASE_URL: 'postgresql://app:s3cr3t-db-value@db.internal:5432/app',
  JWT_ACCESS_SECRET: '0123456789abcdef'.repeat(3),
  SMTP_HOST: 'smtp.internal',
  SMTP_PORT: '587',
  MAIL_FROM: 'no-reply@app.test',
};

/** The prefix of the variables of each login provider. */
const providers = oauthProviders.map(({ name }) => name.toUpperCase().replaceAll('-', '_'));

describe('parseConfig', () => {
  it('accepts an unedited .env.example in development', () => {
    expect(parseConfig(example)).toMatchObject({ NODE_ENV: 'development', PORT: 3000 });
  });

  it('turns no login provider on in an unedited .env.example', () => {
    const config = parseConfig(example);
    for (const provider of oauthProviders) expect(provider.credentials(config)).toBeNull();
  });

  it('refuses an unedited .env.example in production', () => {
    const start = () => parseConfig({ ...example, NODE_ENV: 'production' });
    expect(start).toThrow(/JWT_ACCESS_SECRET: still contains the placeholder/);
    expect(start).toThrow(/DATABASE_URL: still contains the placeholder/);
    expect(start).toThrow(/COOKIE_SECURE: must be true in production/);
  });

  it('accepts a complete production config with secure defaults', () => {
    expect(parseConfig(production)).toMatchObject({
      SMTP_PORT: 587,
      COOKIE_SECURE: true,
      REQUIRE_EMAIL_VERIFICATION: true,
    });
  });

  it('trusts no proxy unless told how many there are', () => {
    expect(parseConfig(production).TRUST_PROXY_HOPS).toBe(0);
    expect(parseConfig({ ...production, TRUST_PROXY_HOPS: '2' }).TRUST_PROXY_HOPS).toBe(2);
    // Express would trust every address with `true`.
    for (const value of ['true', '-1', '1.5']) {
      expect(() => parseConfig({ ...production, TRUST_PROXY_HOPS: value })).toThrow(
        /TRUST_PROXY_HOPS/,
      );
    }
  });

  it('lowercases SEED_ADMIN_EMAIL, because emails are stored that way', () => {
    const config = parseConfig({ ...production, SEED_ADMIN_EMAIL: 'Owner@App.test' });
    expect(config.SEED_ADMIN_EMAIL).toBe('owner@app.test');
  });

  it('applies the production checks when NODE_ENV is not set', () => {
    expect(() =>
      parseConfig({ ...production, NODE_ENV: undefined, COOKIE_SECURE: 'false' }),
    ).toThrow(/COOKIE_SECURE/);
  });

  it.each(['DATABASE_URL', 'JWT_ACCESS_SECRET'])('refuses a missing or empty %s', (key) => {
    expect(() => parseConfig({ ...production, [key]: undefined })).toThrow(key);
    expect(() => parseConfig({ ...production, [key]: '' })).toThrow(key);
  });

  it.each(['SMTP_PASS', ...providers.map((provider) => `${provider}_CLIENT_SECRET`)])(
    'refuses a placeholder %s in production',
    (key) => {
      const user = key === 'SMTP_PASS' ? 'SMTP_USER' : key.replace('_SECRET', '_ID');
      const env = { ...production, [user]: 'id' };
      expect(() => parseConfig({ ...env, [key]: 'value' })).not.toThrow();
      expect(() => parseConfig({ ...env, [key]: 'Change-Me' })).toThrow(
        `${key}: still contains the placeholder`,
      );
    },
  );

  it.each(providers)('refuses a half-configured %s provider', (provider) => {
    expect(() => parseConfig({ ...production, [`${provider}_CLIENT_ID`]: 'id' })).toThrow(
      `${provider}_CLIENT_SECRET`,
    );
  });

  it('requires WEB_ORIGIN in production and defaults to the dev server elsewhere', () => {
    expect(() => parseConfig({ ...production, WEB_ORIGIN: undefined })).toThrow(/WEB_ORIGIN/);
    expect(parseConfig({ ...production, NODE_ENV: 'test', WEB_ORIGIN: undefined })).toMatchObject({
      WEB_ORIGIN: 'http://localhost:5173',
    });
  });

  it.each(['https://app.test/', 'https://app.test/path', 'ftp://app.test', '*'])(
    'refuses %s as WEB_ORIGIN',
    (origin) => {
      expect(() => parseConfig({ ...production, WEB_ORIGIN: origin })).toThrow(/WEB_ORIGIN/);
    },
  );

  it('refuses a web origin without https in production', () => {
    const env = { ...production, WEB_ORIGIN: 'http://app.test' };
    expect(() => parseConfig(env)).toThrow('WEB_ORIGIN: must use https in production');
    expect(parseConfig({ ...env, NODE_ENV: 'development' }).WEB_ORIGIN).toBe('http://app.test');
  });

  it.each(['a'.repeat(48), 'abc123'.repeat(8)])(
    'refuses %s as the JWT secret in production',
    (secret) => {
      const env = { ...production, JWT_ACCESS_SECRET: secret };
      expect(() => parseConfig(env)).toThrow('JWT_ACCESS_SECRET: repeats too few characters');
    },
  );

  it('turns the API docs off in production, unless they are turned on', () => {
    expect(parseConfig(production).API_DOCS_ENABLED).toBe(false);
    expect(parseConfig({ ...production, API_DOCS_ENABLED: 'true' }).API_DOCS_ENABLED).toBe(true);
    const development = { ...production, NODE_ENV: 'development' };
    expect(parseConfig(development).API_DOCS_ENABLED).toBe(true);
    expect(parseConfig({ ...development, API_DOCS_ENABLED: 'false' }).API_DOCS_ENABLED).toBe(false);
  });

  it('refuses SMTP_USER without SMTP_PASS', () => {
    expect(() => parseConfig({ ...production, SMTP_USER: 'app' })).toThrow(/SMTP_PASS/);
  });

  it('refuses a short JWT secret and a non-Postgres URL without echoing the values', () => {
    const env = {
      ...production,
      JWT_ACCESS_SECRET: 'too-short-value',
      DATABASE_URL: 'mysql://app:db-password@db/app',
    };
    let message = '';
    try {
      parseConfig(env);
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('JWT_ACCESS_SECRET');
    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('too-short-value');
    expect(message).not.toContain('db-password');
  });
});
