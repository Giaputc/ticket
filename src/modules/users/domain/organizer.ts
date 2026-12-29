import { UserRoleEntity } from './base.user.js';
import { ROLES } from './roles.js';

/** Thực thể 2: ORGANIZER — tổ chức sự kiện, sở hữu sự kiện & loại vé của mình. */
export class Organizer extends UserRoleEntity {
  static readonly code = ROLES.ORGANIZER;

  get isOrganizer(): boolean {
    return this.has(ROLES.ORGANIZER);
  }

  canCreateEvents(): boolean {
    return this.isOrganizer;
  }

  ownsEvent(organizerId: string): boolean {
    return this.id === organizerId;
  }

  /** Organizer chỉ quản lý event của mình; ADMIN có quyền override. */
  canManageEvent(organizerId: string): boolean {
    return this.has(ROLES.ADMIN) || (this.isOrganizer && this.ownsEvent(organizerId));
  }

  canViewEvent(status: 'APPROVED' | 'PENDING' | 'DRAFT' | 'REJECTED' | 'CANCELLED', organizerId: string): boolean {
    return status === 'APPROVED' || this.canManageEvent(organizerId);
  }
}
