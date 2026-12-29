import { ForbiddenError } from '../../common/errors/AppError.js';
import type { AuthUser } from '../../common/types/auth.js';
import { Customer, toUserEntities } from './domain/index.js';

/** Chính sách riêng của thực thể CUSTOMER, dùng lại bởi module orders/payments sau này. */
export class CustomerService {
  assertCanPurchase(actor: AuthUser): Customer {
    const customer = toUserEntities(actor).customer;
    if (!customer.canPurchaseTickets()) {
      throw new ForbiddenError('Only CUSTOMER can purchase tickets');
    }
    return customer;
  }

  canPurchase(actor: AuthUser): boolean {
    return toUserEntities(actor).customer.canPurchaseTickets();
  }
}

export const customerService = new CustomerService();
