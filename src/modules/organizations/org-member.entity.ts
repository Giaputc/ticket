import type { OrgRole } from '@prisma/client';

/** Vai trò trong tổ chức (khác với system role ADMIN của toàn hệ thống). */
export const ORG_ROLES = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
} as const satisfies Record<string, OrgRole>;

export const ORG_ROLE_RANK: Record<OrgRole, number> = {
  MEMBER: 1,
  ADMIN: 2,
  OWNER: 3,
};

export function hasOrgRoleRank(actual: OrgRole, minimum: OrgRole): boolean {
  return ORG_ROLE_RANK[actual] >= ORG_ROLE_RANK[minimum];
}

/** Thực thể liên kết User <-> Organization kèm vai trò quản trị. */
export class OrgMemberEntity {
  constructor(
    public readonly organizationId: string,
    public readonly userId: string,
    public readonly role: OrgRole,
  ) {}

  hasAtLeast(minimum: OrgRole): boolean {
    return hasOrgRoleRank(this.role, minimum);
  }

  canManageEvents(): boolean {
    return this.hasAtLeast(ORG_ROLES.MEMBER);
  }

  canManageMembers(): boolean {
    return this.hasAtLeast(ORG_ROLES.ADMIN);
  }

  canDeleteOrganization(): boolean {
    return this.role === ORG_ROLES.OWNER;
  }
}
