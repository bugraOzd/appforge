import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { redact } from './redact.js';
import { RedactingLogger } from './redacting-logger.js';

const TOKEN = randomBytes(32).toString('base64url');
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl';

describe('redact', () => {
  it.each([
    ['an email', 'Key (email)=(jane.doe+x@mail.example.com) exists', 'jane.doe', 'example.com'],
    ['a database URL', 'connect postgresql://app:p4ss@db:5432/app', 'p4ss', 'app:'],
    ['a JWT', `bad token ${JWT}`, 'eyJ', 'c2lnbmF0dXJl'],
    ['an opaque token', `lookup of ${TOKEN} failed`, TOKEN],
    ['a link from a mail', `https://app.test/reset-password#token=${TOKEN}`, TOKEN],
    ['a password in JSON', '{"newPassword":"correct horse","x":1}', 'correct', 'horse'],
    ['a password in an object', "{ password: 'correct horse' }", 'correct', 'horse'],
    ['a password hash', 'row $argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA', 'c2FsdA', 'aGFzaA'],
    ['a cookie header', 'cookie: theme=dark; access_token=abc; refresh_token=def', 'abc', 'def'],
    ['an authorization header', 'Authorization: Bearer abc.def', 'Bearer', 'abc.def'],
    ['a secret setting', 'JWT_ACCESS_SECRET=hunter2 PORT=3000', 'hunter2'],
  ])('masks %s', (_, text, ...secrets) => {
    for (const secret of secrets) expect(redact(text)).not.toContain(secret);
  });

  it('keeps what is needed to find a bug', () => {
    const text = [
      'TypeError: x is not a function',
      '    at AccessTokenService.sign (/repo/apps/api/src/auth/access-token.service.ts:27:5)',
      '    at /repo/node_modules/.pnpm/@nestjs+core@12.7.6_abc/node_modules/@nestjs/core/index.js:1:2',
      'user 6f1c2b1e-0a51-4a52-9a0e-7d1f3b8f6c11 from 203.0.113.7 at http://localhost:3000/api',
    ].join('\n');
    expect(redact(text)).toBe(text);
  });

  it('stays fast for long inputs that almost match', () => {
    const inputs = [
      'a'.repeat(200_000),
      '-eyJ'.repeat(50_000),
      'token'.repeat(40_000),
      '://'.repeat(60_000),
    ];
    const start = performance.now();
    for (const input of inputs) redact(input);
    // Takes a few milliseconds. A pattern with quadratic behavior would need many seconds.
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('RedactingLogger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function capture(log: (logger: RedactingLogger) => void): string {
    const output: string[] = [];
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, 'write').mockImplementation((chunk) => {
        output.push(String(chunk));
        return true;
      });
    }
    log(new RedactingLogger());
    vi.restoreAllMocks();
    return output.join('');
  }

  it.each<[string, (logger: RedactingLogger) => void]>([
    [
      'a message',
      (logger) => {
        logger.log('hello jane@example.com');
      },
    ],
    [
      'a stack',
      (logger) => {
        logger.error('failed', 'Error: jane@example.com\n    at x.js:1:1', 'Test');
      },
    ],
    [
      'an object',
      (logger) => {
        logger.warn({ hello: { user: 'jane@example.com' } });
      },
    ],
    [
      'an error with a cause',
      (logger) => {
        logger.error(new Error('hello', { cause: new Error('jane@example.com') }));
      },
    ],
  ])('masks %s', (_, log) => {
    const output = capture(log);
    expect(output).toContain('[email]');
    expect(output).not.toContain('jane');
  });
});
