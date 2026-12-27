import { Inject, Injectable } from '@nestjs/common';
import { errors, jwtVerify, SignJWT, type JWTVerifyOptions } from 'jose';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../config/config.js';

const ALGORITHM = 'HS256';
const ISSUER = 'appforge';
const LIFETIME = '15m';

const claimsSchema = z.object({ sub: z.uuid(), fam: z.uuid() });

export interface Session {
  userId: string;
  /** The refresh token family this access token was issued with. Logout revokes it. */
  familyId: string;
}

@Injectable()
export class AccessTokenService {
  private readonly key: Uint8Array;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.key = new TextEncoder().encode(config.JWT_ACCESS_SECRET);
  }

  sign({ userId, familyId }: Session): Promise<string> {
    return new SignJWT({ fam: familyId })
      .setProtectedHeader({ alg: ALGORITHM })
      .setIssuer(ISSUER)
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(LIFETIME)
      .sign(this.key);
  }

  /** Returns null unless the token is valid and not expired. */
  verify(token: string): Promise<Session | null> {
    return this.read(token);
  }

  /** For logout only: the signature must be valid, but the token may have expired. */
  verifyIgnoringExpiry(token: string): Promise<Session | null> {
    return this.read(token, { currentDate: new Date(0) });
  }

  private async read(token: string, options?: JWTVerifyOptions): Promise<Session | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: [ALGORITHM],
        issuer: ISSUER,
        requiredClaims: ['exp'],
        ...options,
      });
      const { sub, fam } = claimsSchema.parse(payload);
      return { userId: sub, familyId: fam };
    } catch (error) {
      if (error instanceof errors.JOSEError || error instanceof z.ZodError) return null;
      throw error;
    }
  }
}
