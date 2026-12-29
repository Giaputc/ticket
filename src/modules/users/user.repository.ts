import type { Prisma, RoleCode, User, UserStatus } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { UserEntity } from './user.entity.js';

export type UserWithRelations = User & {
  userRoles: Array<{ role: { code: RoleCode } }>;
  orgMemberships: Array<{ organizationId: string; role: 'OWNER' | 'ADMIN' | 'MEMBER' }>;
  customerProfile: { id: string } | null;
};

const userInclude = {
  userRoles: { include: { role: true } },
  orgMemberships: { select: { organizationId: true, role: true } },
  customerProfile: { select: { id: true } },
} satisfies Prisma.UserInclude;

export class UserRepository {
  findById(id: string): Promise<UserWithRelations | null> {
    return prisma.user.findUnique({ where: { id }, include: userInclude });
  }

  findByEmail(email: string): Promise<UserWithRelations | null> {
    return prisma.user.findUnique({ where: { email }, include: userInclude });
  }

  create(data: Prisma.UserCreateInput): Promise<UserWithRelations> {
    return prisma.user.create({ data, include: userInclude });
  }

  update(id: string, data: Prisma.UserUpdateInput): Promise<UserWithRelations> {
    return prisma.user.update({ where: { id }, data, include: userInclude });
  }

  delete(id: string): Promise<UserWithRelations> {
    return prisma.user.delete({ where: { id }, include: userInclude });
  }

  findMany(skip: number, take: number): Promise<UserWithRelations[]> {
    return prisma.user.findMany({ orderBy: { createdAt: 'desc' }, skip, take, include: userInclude });
  }

  count(): Promise<number> {
    return prisma.user.count();
  }

  setStatusAndRevokeTokens(id: string, status: UserStatus): Promise<UserWithRelations> {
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

  replaceRoles(id: string, roleIds: string[]): Promise<UserWithRelations> {
    return prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({ data: roleIds.map((roleId) => ({ userId: id, roleId })) });
      return tx.user.findUniqueOrThrow({ where: { id }, include: userInclude });
    });
  }

  toEntity(user: UserWithRelations): UserEntity {
    return new UserEntity(
      user.id,
      user.email,
      user.name,
      user.status,
      user.userRoles.map((ur) => ur.role.code),
      user.orgMemberships,
      user.customerProfile?.id ?? null,
    );
  }
}

export const userRepository = new UserRepository();
