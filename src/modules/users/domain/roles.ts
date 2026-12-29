import type { RoleCode } from '@prisma/client';

/** Nguồn chân lý duy nhất cho 3 loại tài khoản của hệ thống. */
export const ROLES = {
  ADMIN: 'ADMIN',
  ORGANIZER: 'ORGANIZER',
  CUSTOMER: 'CUSTOMER',
} as const satisfies Record<string, RoleCode>;

export type Role = RoleCode;

export function hasRole(roles: readonly RoleCode[], role: RoleCode): boolean {
  return roles.includes(role);
}

export function hasAnyRole(roles: readonly RoleCode[], allowed: readonly RoleCode[]): boolean {
  return allowed.some((role) => hasRole(roles, role));
}
