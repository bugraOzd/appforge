import { randomBytes } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { argon2id, hash, verify } from 'argon2';

/** The second recommended option of RFC 9106. Above the OWASP minimum of 19 MiB, t=2, p=1. */
const HASH_OPTIONS = {
  type: argon2id,
  memoryCost: 64 * 1024,
  timeCost: 3,
  parallelism: 4,
} as const;

@Injectable()
export class PasswordService implements OnModuleInit {
  private dummyHash = '';

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.hash(randomBytes(32).toString('base64url'));
  }

  hash(password: string): Promise<string> {
    return hash(password, HASH_OPTIONS);
  }

  /**
   * Without a stored hash (unknown email or social-only account) this verifies against a dummy
   * hash and returns false, so that the response takes about as long as for a wrong password.
   */
  async verify(storedHash: string | null | undefined, password: string): Promise<boolean> {
    const matches = await verify(storedHash ?? this.dummyHash, password);
    return matches && Boolean(storedHash);
  }
}
