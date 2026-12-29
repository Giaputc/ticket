import { UserRoleEntity } from './base.user.js';
import { ROLES } from './roles.js';

/** Thực thể 3: CUSTOMER — khách đặt vé (sẽ dùng ở module orders/payments/tickets). */
export class Customer extends UserRoleEntity {
  static readonly code = ROLES.CUSTOMER;

  get isCustomer(): boolean {
    return this.has(ROLES.CUSTOMER);
  }

  canPurchaseTickets(): boolean {
    return this.hasAny(ROLES.CUSTOMER, ROLES.ADMIN);
  }
}
