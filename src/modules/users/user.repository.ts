import type { Prisma, RoleCode, User, UserStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export type UserWithRoles = User & {
  userRoles: Array<{ role: { code: RoleCode } }>;
};

const userInclude = {
  userRoles: { include: { role: true } },
} satisfies Prisma.UserInclude;

export class UserRepository {
  findById(id: string): Promise<UserWithRoles | null> {
    return prisma.user.findUnique({ where: { id }, include: userInclude });
  }

  findByEmail(email: string): Promise<UserWithRoles | null> {
    return prisma.user.findUnique({ where: { email }, include: userInclude });
  }

  create(data: Prisma.UserCreateInput): Promise<UserWithRoles> {
    return prisma.user.create({ data, include: userInclude });
  }

  update(id: string, data: Prisma.UserUpdateInput): Promise<UserWithRoles> {
    return prisma.user.update({ where: { id }, data, include: userInclude });
  }

  delete(id: string): Promise<UserWithRoles> {
    return prisma.user.delete({ where: { id }, include: userInclude });
  }

  findMany(skip: number, take: number): Promise<UserWithRoles[]> {
    return prisma.user.findMany({ orderBy: { createdAt: 'desc' }, skip, take, include: userInclude });
  }

  count(): Promise<number> {
    return prisma.user.count();
  }

  /** Đổi trạng thái và thu hồi mọi refresh token trong cùng transaction. */
  setStatusAndRevokeTokens(id: string, status: UserStatus): Promise<UserWithRoles> {
    return prisma
      .$transaction([
        prisma.user.update({ where: { id }, data: { status }, include: userInclude }),
        prisma.refreshToken.deleteMany({ where: { userId: id } }),
      ])
      .then(([user]) => user);
  }

  findRolesByCodes(codes: RoleCode[]): Promise<Array<{ id: string; code: RoleCode }>> {
    return prisma.role.findMany({ where: { code: { in: codes } }, select: { id: true, code: true } });
  }

  /** Thay toàn bộ role của user trong 1 transaction. */
  replaceRoles(id: string, roleIds: string[]): Promise<UserWithRoles> {
    return prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({ data: roleIds.map((roleId) => ({ userId: id, roleId })) });
      return tx.user.findUniqueOrThrow({ where: { id }, include: userInclude });
    });
  }
}

export const userRepository = new UserRepository();
