import type { RoleCode, UserStatus } from '@prisma/client';
import { Admin } from './admin.js';
import { Customer } from './customer.js';
import { Organizer } from './organizer.js';

export { ROLES, hasRole, hasAnyRole, type Role } from './roles.js';
export { UserRoleEntity } from './base.user.js';
export { Admin } from './admin.js';
export { Organizer } from './organizer.js';
export { Customer } from './customer.js';

/** Ba góc nhìn của cùng 1 tài khoản (1 user có thể mang nhiều role). */
export interface UserEntities {
  id: string;
  email: string;
  status: UserStatus;
  roles: RoleCode[];
  admin: Admin;
  organizer: Organizer;
  customer: Customer;
}

export function toUserEntities(user: {
  id: string;
  email: string;
  status: UserStatus;
  roles: RoleCode[];
}): UserEntities {
  return {
    id: user.id,
    email: user.email,
    status: user.status,
    roles: user.roles,
    admin: new Admin(user.id, user.email, user.roles),
    organizer: new Organizer(user.id, user.email, user.roles),
    customer: new Customer(user.id, user.email, user.roles),
  };
}

/** Chuyển bản ghi Prisma (có userRoles) thành 3 thực thể domain. */
export function toUserEntitiesFromRecord(user: {
  id: string;
  email: string;
  status: UserStatus;
  userRoles: Array<{ role: { code: RoleCode } }>;
}): UserEntities {
  return toUserEntities({
    id: user.id,
    email: user.email,
    status: user.status,
    roles: user.userRoles.map((ur) => ur.role.code),
  });
}
