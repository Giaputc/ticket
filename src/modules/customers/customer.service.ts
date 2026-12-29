import { ForbiddenError, NotFoundError } from '../../common/errors/AppError.js';
import type { AuthUser } from '../../common/types/auth.js';
import { CustomerEntity } from './customer.entity.js';
import { toCustomerResponse, type CustomerResponseDTO, type UpdateCustomerInput } from './customer.dto.js';
import { customerRepository, type CustomerRepository } from './customer.repository.js';

/** Nghiệp vụ profile khách hàng; `assertCanPurchase` sẽ được module orders dùng. */
export class CustomerService {
  constructor(private readonly customers: CustomerRepository) {}

  assertCanPurchase(actor: AuthUser): CustomerEntity {
    if (!actor.customerId) {
      throw new ForbiddenError('Customer profile is required to purchase tickets');
    }
    return new CustomerEntity(actor.customerId, actor.id, null, null);
  }

  async getMe(actor: AuthUser): Promise<CustomerResponseDTO> {
    const customer = await this.customers.findByUserId(actor.id);
    if (!customer) {
      throw new NotFoundError('Customer profile not found');
    }
    return toCustomerResponse(customer);
  }

  async updateMe(actor: AuthUser, input: UpdateCustomerInput): Promise<CustomerResponseDTO> {
    const existing = await this.customers.findByUserId(actor.id);
    if (!existing) {
      throw new NotFoundError('Customer profile not found');
    }
    return toCustomerResponse(
      await this.customers.updateByUserId(actor.id, {
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
      }),
    );
  }
}

export const customerService = new CustomerService(customerRepository);
