import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export class CustomerRepository {
  createForUser(userId: string, data: { phone?: string | null; organizationId?: string | null } = {}) {
    return prisma.customer.create({
      data: { userId, phone: data.phone ?? null, organizationId: data.organizationId ?? null },
    });
  }

  findById(id: string) {
    return prisma.customer.findUnique({ where: { id } });
  }

  findByUserId(userId: string) {
    return prisma.customer.findUnique({ where: { userId } });
  }

  updateByUserId(userId: string, data: Prisma.CustomerUpdateInput) {
    return prisma.customer.update({ where: { userId }, data });
  }
}

export const customerRepository = new CustomerRepository();
