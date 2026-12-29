import type { Prisma, RoleCode, User } from '@prisma/client';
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
}

export const userRepository = new UserRepository();
