import type { OrgRole, RoleCode, UserStatus } from '@prisma/client';
import type { AuthUser } from '../../common/types/auth.js';
import { ORG_ROLES, hasOrgRoleRank } from '../organizations/org-member.entity.js';

/** Tài khoản gốc (Identity): email, passwordHash (ở DB), status + các liên kết. */
export class UserEntity implements AuthUser {
  constructor(
    public readonly id: string,
    public readonly email: string,
    public readonly name: string,
    public readonly status: UserStatus,
    public readonly roles: RoleCode[],
    public readonly orgMemberships: Array<{ organizationId: string; role: OrgRole }>,
    public readonly customerId: string | null,
  ) {}

  get isAdmin(): boolean {
    return this.roles.includes('ADMIN');
  }

  get isActive(): boolean {
    return this.status === 'ACTIVE';
  }

  membershipIn(organizationId: string): { organizationId: string; role: OrgRole } | undefined {
    return this.orgMemberships.find((m) => m.organizationId === organizationId);
  }

  belongsToOrg(organizationId: string, minimum: OrgRole = ORG_ROLES.MEMBER): boolean {
    const membership = this.membershipIn(organizationId);
    return membership ? hasOrgRoleRank(membership.role, minimum) : false;
  }

  get organizationIds(): string[] {
    return this.orgMemberships.map((m) => m.organizationId);
  }
}

export function toUserEntity(user: AuthUser): UserEntity {
  return new UserEntity(
    user.id,
    user.email,
    user.name,
    user.status,
    user.roles,
    user.orgMemberships,
    user.customerId,
  );
}
