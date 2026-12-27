import * as argon2 from 'argon2';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PasswordService } from './password.service.js';

vi.mock('argon2', { spy: true });

describe('PasswordService', () => {
  const passwords = new PasswordService();
  let stored: string;

  beforeAll(async () => {
    await passwords.onModuleInit();
    stored = await passwords.hash('correct horse battery');
  });

  it('accepts only the right password', async () => {
    expect(await passwords.verify(stored, 'correct horse battery')).toBe(true);
    expect(await passwords.verify(stored, 'wrong horse battery')).toBe(false);
  });

  it.each([null, undefined])('does the same hashing work when the hash is %s', async (missing) => {
    vi.mocked(argon2.verify).mockClear();
    expect(await passwords.verify(missing, 'any password')).toBe(false);

    expect(argon2.verify).toHaveBeenCalledOnce();
    const dummy = vi.mocked(argon2.verify).mock.calls[0]?.[0] ?? '';
    const parameters = (hash: string) => hash.split('$').slice(0, 4);
    expect(parameters(dummy)).toEqual(parameters(stored));
  });
});
