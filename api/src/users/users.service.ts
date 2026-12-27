import { Injectable } from '@nestjs/common';
import type { OAuthAccount, User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface NewUser {
  email: string;
  displayName: string;
  passwordHash: string;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findActiveById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id, isActive: true } });
  }

  findActiveWithProviders(id: string): Promise<(User & { oauthAccounts: OAuthAccount[] }) | null> {
    return this.prisma.user.findUnique({
      where: { id, isActive: true },
      include: { oauthAccounts: { orderBy: { provider: 'asc' } } },
    });
  }

  /**
   * Returns false and changes nothing when the email is taken. Skips instead of catching the
   * error, because PostgreSQL would write the email of a refused row to its own log.
   */
  async createIfEmailIsFree(user: NewUser): Promise<boolean> {
    const { count } = await this.prisma.user.createMany({ data: [user], skipDuplicates: true });
    return count === 1;
  }
}
