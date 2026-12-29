import { describe, expect, it } from 'vitest';
import { Admin, Customer, Organizer, ROLES, toUserEntities } from '../src/modules/users/index.js';

describe('3 thực thể người dùng trong modules/users/domain', () => {
  it('Admin: quản trị user & duyệt sự kiện', () => {
    const entities = toUserEntities({ id: 'admin-1', email: 'admin@test.local', status: 'ACTIVE', roles: [ROLES.ADMIN] });
    expect(entities.admin).toBeInstanceOf(Admin);
    expect(entities.admin.canManageUsers()).toBe(true);
    expect(entities.admin.canReviewEvents()).toBe(true);
    expect(entities.organizer.isOrganizer).toBe(false);
    expect(entities.customer.isCustomer).toBe(false);
  });

  it('Organizer: tạo sự kiện và chỉ quản lý event của mình', () => {
    const entities = toUserEntities({ id: 'org-1', email: 'org@test.local', status: 'ACTIVE', roles: [ROLES.ORGANIZER] });
    expect(entities.organizer).toBeInstanceOf(Organizer);
    expect(entities.organizer.canCreateEvents()).toBe(true);
    expect(entities.organizer.ownsEvent('org-1')).toBe(true);
    expect(entities.organizer.ownsEvent('org-2')).toBe(false);
    expect(entities.organizer.canManageEvent('org-1')).toBe(true);
    expect(entities.organizer.canManageEvent('org-2')).toBe(false);
    expect(entities.organizer.canViewEvent('PENDING', 'org-1')).toBe(true);
    expect(entities.organizer.canViewEvent('PENDING', 'org-2')).toBe(false);
    expect(entities.organizer.canViewEvent('APPROVED', 'org-2')).toBe(true);
  });

  it('Customer: quyền đặt vé', () => {
    const entities = toUserEntities({ id: 'cus-1', email: 'cus@test.local', status: 'ACTIVE', roles: [ROLES.CUSTOMER] });
    expect(entities.customer).toBeInstanceOf(Customer);
    expect(entities.customer.isCustomer).toBe(true);
    expect(entities.customer.canPurchaseTickets()).toBe(true);
    expect(entities.admin.isAdmin).toBe(false);

    const noRoles = toUserEntities({ id: 'none', email: 'none@test.local', status: 'ACTIVE', roles: [] });
    expect(noRoles.customer.canPurchaseTickets()).toBe(false);
    expect(noRoles.organizer.canCreateEvents()).toBe(false);
    expect(noRoles.admin.canManageUsers()).toBe(false);
  });

  it('1 user có thể mang nhiều role (ADMIN override event của organizer)', () => {
    const entities = toUserEntities({
      id: 'both-1',
      email: 'both@test.local',
      status: 'ACTIVE',
      roles: [ROLES.ADMIN, ROLES.ORGANIZER],
    });
    expect(entities.admin.canManageUsers()).toBe(true);
    expect(entities.organizer.canCreateEvents()).toBe(true);
    expect(entities.organizer.canManageEvent('other-organizer')).toBe(true);
    expect(entities.customer.canPurchaseTickets()).toBe(true);
  });
});
