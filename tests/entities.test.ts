import { describe, expect, it } from 'vitest';
import { UserEntity } from '../src/modules/users/user.entity.js';
import { OrganizationEntity } from '../src/modules/organizations/organization.entity.js';
import { OrgMemberEntity, ORG_ROLES, hasOrgRoleRank } from '../src/modules/organizations/org-member.entity.js';
import { CustomerEntity } from '../src/modules/customers/customer.entity.js';

describe('Các thực thể theo mô hình Organization + Membership + Customer', () => {
  it('UserEntity: Identity + system role + membership trong tổ chức', () => {
    const user = new UserEntity(
      'u1',
      'owner@test.local',
      'Owner',
      'ACTIVE',
      [],
      [{ organizationId: 'org1', role: 'OWNER' }],
      'cus1',
    );
    expect(user.isActive).toBe(true);
    expect(user.isAdmin).toBe(false);
    expect(user.organizationIds).toEqual(['org1']);
    expect(user.belongsToOrg('org1', ORG_ROLES.ADMIN)).toBe(true);
    expect(user.belongsToOrg('org2')).toBe(false);

    const sysAdmin = new UserEntity('u2', 'admin@test.local', 'Admin', 'ACTIVE', ['ADMIN'], [], null);
    expect(sysAdmin.isAdmin).toBe(true);
  });

  it('OrganizationEntity & OrgMemberEntity: phân cấp OWNER > ADMIN > MEMBER', () => {
    const org = new OrganizationEntity('org1', 'Tech Events Co.', '0312345678', 'PRO');
    expect(org.isPaidPlan).toBe(true);
    expect(new OrganizationEntity('org2', 'Free Org', null, 'FREE').isPaidPlan).toBe(false);

    expect(hasOrgRoleRank('OWNER', 'ADMIN')).toBe(true);
    expect(hasOrgRoleRank('MEMBER', 'ADMIN')).toBe(false);

    const owner = new OrgMemberEntity('org1', 'u1', ORG_ROLES.OWNER);
    const admin = new OrgMemberEntity('org1', 'u2', ORG_ROLES.ADMIN);
    const member = new OrgMemberEntity('org1', 'u3', ORG_ROLES.MEMBER);

    expect(owner.canManageEvents()).toBe(true);
    expect(owner.canManageMembers()).toBe(true);
    expect(owner.canDeleteOrganization()).toBe(true);
    expect(admin.canManageMembers()).toBe(true);
    expect(admin.canDeleteOrganization()).toBe(false);
    expect(member.canManageEvents()).toBe(true);
    expect(member.canManageMembers()).toBe(false);
  });

  it('CustomerEntity: profile mua hàng gắn userId', () => {
    const customer = new CustomerEntity('cus1', 'u1', 'org1', '0912345678');
    expect(customer.userId).toBe('u1');
    expect(customer.organizationId).toBe('org1');
    expect(customer.canPurchase()).toBe(true);
  });
});
