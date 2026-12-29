import type { RefreshToken } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export class RefreshTokenRepository {
  create(data: {
    tokenHash: string;
    userId: string;
    expiresAt: Date;
  }): Promise<RefreshToken> {
    return prisma.refreshToken.create({ data });
  }

  findByTokenHash(tokenHash: string): Promise<RefreshToken | null> {
    return prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  revoke(record: RefreshToken): Promise<RefreshToken> {
    return prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });
  }

  /** Thu hồi token cũ và cấp token mới trong cùng một transaction. */
  rotate(
    oldRecord: RefreshToken,
    newData: { tokenHash: string; userId: string; expiresAt: Date },
  ): Promise<RefreshToken> {
    return prisma
      .$transaction([
        prisma.refreshToken.update({
          where: { id: oldRecord.id },
          data: { revokedAt: new Date() },
        }),
        prisma.refreshToken.create({ data: newData }),
      ])
      .then(([, created]) => created);
  }

}

export const refreshTokenRepository = new RefreshTokenRepository();
