import type { Event, EventStatus, Inventory, TicketType } from '@prisma/client';
import { z } from 'zod';

export const eventIdParamsSchema = z.object({
  id: z.string().uuid(),
});

const isoDate = z.iso.datetime({ offset: true }).or(z.iso.datetime());

const baseEventSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().max(2000).nullish(),
  location: z.string().trim().min(2).max(200),
  startAt: isoDate,
  endAt: isoDate,
});

export const createEventSchema = baseEventSchema
  .extend({ organizationId: z.string().uuid() })
  .refine((data) => new Date(data.endAt) > new Date(data.startAt), {
    message: 'endAt must be after startAt',
    path: ['endAt'],
  });

export const updateEventSchema = baseEventSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field must be provided' },
);

export const eventListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
});

export const createTicketTypeSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    price: z.number().int().min(0), // đơn vị nhỏ nhất (ví dụ VND)
    totalQuantity: z.number().int().positive(),
    limitPerUser: z.number().int().positive().default(5),
    saleStartAt: isoDate.optional(),
    saleEndAt: isoDate.optional(),
  })
  .refine(
    (data) =>
      !data.saleStartAt ||
      !data.saleEndAt ||
      new Date(data.saleEndAt) > new Date(data.saleStartAt),
    { message: 'saleEndAt must be after saleStartAt', path: ['saleEndAt'] },
  );

export const reviewEventSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
});

export type EventIdParams = z.infer<typeof eventIdParamsSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type EventListQuery = z.infer<typeof eventListQuerySchema>;
export type CreateTicketTypeInput = z.infer<typeof createTicketTypeSchema>;
export type ReviewEventInput = z.infer<typeof reviewEventSchema>;

export type TicketTypeWithInventory = TicketType & { inventory: Inventory | null };
export type EventWithDetails = Event & { ticketTypes: TicketTypeWithInventory[] };

export interface InventoryResponseDTO {
  total: number;
  available: number;
  reserved: number;
  sold: number;
}

export interface TicketTypeResponseDTO {
  id: string;
  eventId: string;
  name: string;
  price: number;
  totalQuantity: number;
  limitPerUser: number;
  saleStartAt: Date | null;
  saleEndAt: Date | null;
  inventory: InventoryResponseDTO | null;
  createdAt: Date;
}

export interface EventResponseDTO {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  location: string;
  startAt: Date;
  endAt: Date;
  status: EventStatus;
  ticketTypes: TicketTypeResponseDTO[];
  createdAt: Date;
  updatedAt: Date;
}

export function toTicketTypeResponse(tt: TicketTypeWithInventory): TicketTypeResponseDTO {
  return {
    id: tt.id,
    eventId: tt.eventId,
    name: tt.name,
    price: tt.price,
    totalQuantity: tt.totalQuantity,
    limitPerUser: tt.limitPerUser,
    saleStartAt: tt.saleStartAt,
    saleEndAt: tt.saleEndAt,
    inventory: tt.inventory
      ? {
          total: tt.inventory.total,
          available: tt.inventory.available,
          reserved: tt.inventory.reserved,
          sold: tt.inventory.sold,
        }
      : null,
    createdAt: tt.createdAt,
  };
}

export function toEventResponse(event: EventWithDetails): EventResponseDTO {
  return {
    id: event.id,
    organizationId: event.organizationId,
    title: event.title,
    description: event.description,
    location: event.location,
    startAt: event.startAt,
    endAt: event.endAt,
    status: event.status,
    ticketTypes: event.ticketTypes.map(toTicketTypeResponse),
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}
