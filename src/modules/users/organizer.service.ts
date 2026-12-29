import type { EventStatus } from '@prisma/client';
import { ForbiddenError } from '../../common/errors/AppError.js';
import type { AuthUser } from '../../common/types/auth.js';
import { Organizer, toUserEntities } from './domain/index.js';

/** Chính sách & nghiệp vụ riêng của thực thể ORGANIZER, dùng lại bởi module events. */
export class OrganizerService {
  assertCanCreateEvents(actor: AuthUser): Organizer {
    const organizer = toUserEntities(actor).organizer;
    if (!organizer.canCreateEvents()) {
      throw new ForbiddenError('Only ORGANIZER can create events');
    }
    return organizer;
  }

  assertCanManageEvent(actor: AuthUser, organizerId: string): Organizer {
    const organizer = toUserEntities(actor).organizer;
    if (!organizer.canManageEvent(organizerId)) {
      throw new ForbiddenError('You can only manage your own events');
    }
    return organizer;
  }

  canViewEvent(actor: AuthUser | undefined, status: EventStatus, organizerId: string): boolean {
    return toUserEntities(actor ?? { id: '', email: '', status: 'ACTIVE', roles: [] }).organizer.canViewEvent(
      status,
      organizerId,
    );
  }
}

export const organizerService = new OrganizerService();
