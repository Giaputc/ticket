import type { RoleCode } from '@prisma/client';
import { hasAnyRole, hasRole } from './roles.js';

/**
 * Lớp nền cho 3 thực thể người dùng (Admin / Organizer / Customer).
 * Chỉ chứa danh tính + khả năng kiểm tra role; không phụ thuộc vào module khác.
 */
export abstract class UserRoleEntity {
  constructor(
    public readonly id: string,
    public readonly email: string,
    public readonly roles: readonly RoleCode[],
  ) {}

  has(role: RoleCode): boolean {
    return hasRole(this.roles, role);
  }

  hasAny(...allowed: RoleCode[]): boolean {
    return hasAnyRole(this.roles, allowed);
  }
}
