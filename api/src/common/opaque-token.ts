import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32;

/** SHA-256 is enough here: the input is 32 random bytes, so it cannot be guessed offline. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** The token goes to the user, the hash into the database. */
export function createToken(): { token: string; tokenHash: string } {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  return { token, tokenHash: hashToken(token) };
}
