import { UserRoleEntity } from './base.user.js';
import { ROLES } from './roles.js';

/** Thực thể 1: ADMIN — quản trị người dùng và duyệt nội dung. */
export class Admin extends UserRoleEntity {
  static readonly code = ROLES.ADMIN;

  get isAdmin(): boolean {
    return this.has(ROLES.ADMIN);
  }

  canManageUsers(): boolean {
    return this.isAdmin;
  }

  canReviewEvents(): boolean {
    return this.isAdmin;
  }

  canManageAnyEvent(): boolean {
    return this.isAdmin;
  }
}
