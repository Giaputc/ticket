import type { AuthUser } from '../../common/types/auth.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../common/errors/AppError.js';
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

export class EventService {
  constructor(private readonly events: EventRepository) {}

  /** Organizer gửi sự kiện mới ở trạng thái PENDING chờ Admin duyệt. */
  async create(input: CreateEventInput, actor: AuthUser): Promise<EventResponseDTO> {
    if (!actor.roles.includes('ORGANIZER')) {
      throw new ForbiddenError('Only ORGANIZER can create events');
    }
    const event = await this.events.create(actor.id, input, 'PENDING');
    return toEventResponse(event);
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
    if (!actor.roles.includes('ORGANIZER')) {
      throw new ForbiddenError('Only ORGANIZER can list own events');
    }
    const events = await this.events.findByOrganizer(actor.id);
    return events.map(toEventResponse);
  }

  async getById(id: string, actor?: AuthUser): Promise<EventResponseDTO> {
    const event = await this.events.findById(id);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    if (!this.canView(event.status, event.organizerId, actor)) {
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
    this.assertOwner(event.organizerId, actor);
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
    this.assertOwner(event.organizerId, actor);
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
    if (!actor.roles.includes('ADMIN')) {
      throw new ForbiddenError('Only ADMIN can review events');
    }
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

  private assertOwner(organizerId: string, actor: AuthUser): void {
    if (organizerId !== actor.id && !actor.roles.includes('ADMIN')) {
      throw new ForbiddenError('You can only manage your own events');
    }
  }

  private canView(status: EventResponseDTO['status'], organizerId: string, actor?: AuthUser): boolean {
    if (status === 'APPROVED') {
      return true;
    }
    if (!actor) {
      return false;
    }
    return actor.roles.includes('ADMIN') || (actor.roles.includes('ORGANIZER') && organizerId === actor.id);
  }
}

export const eventService = new EventService(eventRepository);
