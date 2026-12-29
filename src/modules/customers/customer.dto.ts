import { z } from 'zod';
import type { Customer } from '@prisma/client';

export const updateCustomerSchema = z
  .object({
    phone: z.string().trim().min(8).max(30).nullish(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'At least one field must be provided' });

export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

export interface CustomerResponseDTO {
  id: string;
  userId: string;
  organizationId: string | null;
  phone: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toCustomerResponse(customer: Customer): CustomerResponseDTO {
  return {
    id: customer.id,
    userId: customer.userId,
    organizationId: customer.organizationId,
    phone: customer.phone,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}
