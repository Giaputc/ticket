import type { AuthUser } from '../../common/types/auth.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../common/errors/AppError.js';
import { adminService } from '../users/index.js';
import { toUserEntity } from '../users/user.entity.js';
import { organizationService } from '../organizations/index.js';
import {
  toEventResponse,
  toTicketTypeResponse,
  type CreateEventInput,
  type CreateTicketTypeInput,
  type EventListQuery,
  type EventResponseDTO,
  type ReviewEventInput,
  type TicketTypeResponseDTO,
  type UpdateEventInput,
} from './event.dto.js';
import { eventRepository, type EventRepository } from './event.repository.js';

export interface PaginatedEvents {
  items: EventResponseDTO[];
  total: number;
  page: number;
  limit: number;
}

/** Nghiệp vụ sự kiện & tồn kho; quyền theo tổ chức lấy từ module organizations. */
export class EventService {
  constructor(private readonly events: EventRepository) {}

  /** Thành viên tổ chức gửi sự kiện ở trạng thái PENDING chờ system ADMIN duyệt. */
  async create(input: CreateEventInput, actor: AuthUser): Promise<EventResponseDTO> {
    organizationService.assertCanManageEvents(actor, input.organizationId);
    return toEventResponse(await this.events.create(input, 'PENDING'));
  }

  list(query: EventListQuery): Promise<PaginatedEvents> {
    return this.events
      .searchApproved(query.q, (query.page - 1) * query.limit, query.limit)
      .then(({ items, total }) => ({
        items: items.map(toEventResponse),
        total,
        page: query.page,
        limit: query.limit,
      }));
  }

  async listMine(actor: AuthUser): Promise<EventResponseDTO[]> {
    const orgIds = toUserEntity(actor).organizationIds;
    const events = await this.events.findByOrganizations(orgIds);
    return events.map(toEventResponse);
  }

  async getById(id: string, actor?: AuthUser): Promise<EventResponseDTO> {
    const event = await this.events.findById(id);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    const visible =
      event.status === 'APPROVED' ||
      (actor !== undefined && organizationService.canManageEvents(actor, event.organizationId));
    if (!visible) {
      // Ẩn sự kiện chưa duyệt khỏi công chúng.
      throw new NotFoundError('Event not found');
    }
    return toEventResponse(event);
  }

  async update(id: string, input: UpdateEventInput, actor: AuthUser): Promise<EventResponseDTO> {
    const event = await this.events.findById(id);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    organizationService.assertCanManageEvents(actor, event.organizationId);
    if (event.status !== 'PENDING' && event.status !== 'DRAFT') {
      throw new ConflictError('Only PENDING or DRAFT events can be edited');
    }
    const nextStartAt = input.startAt ? new Date(input.startAt) : event.startAt;
    const nextEndAt = input.endAt ? new Date(input.endAt) : event.endAt;
    if (nextEndAt <= nextStartAt) {
      throw new BadRequestError('endAt must be after startAt');
    }
    return toEventResponse(await this.events.update(id, input));
  }

  /** Tạo loại vé kèm inventory (total = available = totalQuantity). */
  async createTicketType(
    eventId: string,
    input: CreateTicketTypeInput,
    actor: AuthUser,
  ): Promise<TicketTypeResponseDTO> {
    const event = await this.events.findById(eventId);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    organizationService.assertCanManageEvents(actor, event.organizationId);
    if (event.status !== 'APPROVED') {
      throw new ConflictError('Ticket types can only be added to APPROVED events');
    }
    if (input.limitPerUser > input.totalQuantity) {
      throw new BadRequestError('limitPerUser cannot exceed totalQuantity');
    }
    const ticketType = await this.events.createTicketTypeWithInventory(eventId, input);
    return toTicketTypeResponse(ticketType);
  }

  async review(eventId: string, input: ReviewEventInput, actor: AuthUser): Promise<EventResponseDTO> {
    adminService.assertAdmin(actor);
    const updated = await this.events.review(eventId, input.status);
    if (updated === 0) {
      const exists = await this.events.findById(eventId);
      if (!exists) {
        throw new NotFoundError('Event not found');
      }
      throw new ConflictError('Only PENDING events can be reviewed');
    }
    return toEventResponse((await this.events.findById(eventId))!);
  }
}

export const eventService = new EventService(eventRepository);
