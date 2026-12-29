import type { EventStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import type { CreateEventInput, CreateTicketTypeInput, EventWithDetails, TicketTypeWithInventory, UpdateEventInput } from './event.dto.js';

const detailsInclude = {
  ticketTypes: { include: { inventory: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.EventInclude;

export class EventRepository {
  create(input: CreateEventInput, status: EventStatus): Promise<EventWithDetails> {
    return prisma.event.create({
      data: {
        organizationId: input.organizationId,
        title: input.title,
        description: input.description ?? null,
        location: input.location,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        status,
      },
      include: detailsInclude,
    });
  }

  findById(id: string): Promise<EventWithDetails | null> {
    return prisma.event.findUnique({ where: { id }, include: detailsInclude });
  }

  findByIds(ids: string[]): Promise<EventWithDetails[]> {
    return prisma.event.findMany({ where: { id: { in: ids } }, include: detailsInclude });
  }

  findByOrganizations(organizationIds: string[]): Promise<EventWithDetails[]> {
    return prisma.event.findMany({
      where: { organizationId: { in: organizationIds } },
      orderBy: { createdAt: 'desc' },
      include: detailsInclude,
    });
  }

  update(id: string, input: UpdateEventInput): Promise<EventWithDetails> {
    return prisma.event.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.startAt !== undefined ? { startAt: new Date(input.startAt) } : {}),
        ...(input.endAt !== undefined ? { endAt: new Date(input.endAt) } : {}),
      },
      include: detailsInclude,
    });
  }

  /** Tìm kiếm sự kiện đã duyệt bằng SQL thuần (ILIKE + phân trang), sau đó nạp chi tiết. */
  async searchApproved(q: string | undefined, skip: number, take: number): Promise<{ items: EventWithDetails[]; total: number }> {
    const escaped = (q ?? '').replace(/[\\%_]/g, '\\$&');
    const pattern = `%${escaped}%`;
    const rows = await prisma.$queryRaw<Array<{ id: string; total: bigint }>>`
      SELECT e.id, COUNT(*) OVER ()::bigint AS total
      FROM events e
      WHERE e.status = 'APPROVED'
        AND (e.title ILIKE ${pattern} ESCAPE '\\' OR e.location ILIKE ${pattern} ESCAPE '\\')
      ORDER BY e."start_at" ASC, e."created_at" DESC
      LIMIT ${take} OFFSET ${skip}
    `;

    const ids = rows.map((row) => row.id);
    if (ids.length === 0) {
      return { items: [], total: 0 };
    }
    const details = await this.findByIds(ids);
    const rank = new Map(ids.map((id, index) => [id, index]));
    details.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
    return { items: details, total: Number(rows[0]?.total ?? details.length) };
  }

  /** Tạo loại vé + tồn kho trong cùng 1 transaction để đảm bảo total = available. */
  createTicketTypeWithInventory(eventId: string, input: CreateTicketTypeInput): Promise<TicketTypeWithInventory> {
    return prisma.$transaction((tx) =>
      tx.ticketType.create({
        data: {
          eventId,
          name: input.name,
          price: input.price,
          totalQuantity: input.totalQuantity,
          limitPerUser: input.limitPerUser,
          saleStartAt: input.saleStartAt ? new Date(input.saleStartAt) : null,
          saleEndAt: input.saleEndAt ? new Date(input.saleEndAt) : null,
          inventory: {
            create: {
              total: input.totalQuantity,
              available: input.totalQuantity,
              reserved: 0,
              sold: 0,
            },
          },
        },
        include: { inventory: true },
      }),
    );
  }

  /** Conditional update: chỉ chuyển trạng thái nếu đang PENDING, tránh race với admin khác. */
  async review(id: string, status: 'APPROVED' | 'REJECTED'): Promise<number> {
    const result = await prisma.event.updateMany({
      where: { id, status: 'PENDING' },
      data: { status },
    });
    return result.count;
  }
}

export const eventRepository = new EventRepository();
