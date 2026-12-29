import type { OrgRole, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export type OrganizationWithMembers = Prisma.OrganizationGetPayload<{
  include: { members: { include: { user: { select: { id: true; name: true; email: true } } } } };
}>;

const includeMembers = {
  members: {
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.OrganizationInclude;

export interface CreateOrganizationData {
  name: string;
  taxCode?: string | null;
  plan?: string;
  ownerId: string;
}

export class OrganizationRepository {
  /** Tạo tổ chức + gán creator làm OWNER trong cùng transaction. */
  create(input: CreateOrganizationData): Promise<OrganizationWithMembers> {
    return prisma.organization.create({
      data: {
        name: input.name,
        taxCode: input.taxCode ?? null,
        plan: input.plan ?? 'FREE',
        members: { create: [{ userId: input.ownerId, role: 'OWNER' }] },
      },
      include: includeMembers,
    });
  }

  findById(id: string): Promise<OrganizationWithMembers | null> {
    return prisma.organization.findUnique({ where: { id }, include: includeMembers });
  }

  findMany(skip: number, take: number): Promise<OrganizationWithMembers[]> {
    return prisma.organization.findMany({ orderBy: { createdAt: 'desc' }, skip, take, include: includeMembers });
  }

  findByMember(userId: string): Promise<OrganizationWithMembers[]> {
    return prisma.organization.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: 'desc' },
      include: includeMembers,
    });
  }

  count(): Promise<number> {
    return prisma.organization.count();
  }

  findMember(organizationId: string, userId: string) {
    return prisma.orgMember.findUnique({ where: { organizationId_userId: { organizationId, userId } } });
  }

  countOwners(organizationId: string): Promise<number> {
    return prisma.orgMember.count({ where: { organizationId, role: 'OWNER' } });
  }

  upsertMember(organizationId: string, userId: string, role: OrgRole) {
    return prisma.orgMember.upsert({
      where: { organizationId_userId: { organizationId, userId } },
      update: { role },
      create: { organizationId, userId, role },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
  }

  deleteMember(organizationId: string, userId: string) {
    return prisma.orgMember.delete({ where: { organizationId_userId: { organizationId, userId } } });
  }

  update(id: string, data: Prisma.OrganizationUpdateInput): Promise<OrganizationWithMembers> {
    return prisma.organization.update({ where: { id }, data, include: includeMembers });
  }

  delete(id: string): Promise<OrganizationWithMembers> {
    return prisma.organization.delete({ where: { id }, include: includeMembers });
  }
}

export const organizationRepository = new OrganizationRepository();
