import type { AuthUser } from '../../common/types/auth.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../common/errors/AppError.js';
import { hashPassword } from '../../common/utils/password.js';
import { toUserResponse, type UpdateUserInput, type UserListQuery, type UserResponseDTO } from './user.dto.js';
import { userRepository, type UserRepository } from './user.repository.js';

export interface PaginatedUsers {
  items: UserResponseDTO[];
  total: number;
  page: number;
  limit: number;
}

export class UserService {
  constructor(private readonly users: UserRepository) {}

  async list(query: UserListQuery): Promise<PaginatedUsers> {
    const [items, total] = await Promise.all([
      this.users.findMany((query.page - 1) * query.limit, query.limit),
      this.users.count(),
    ]);
    return {
      items: items.map(toUserResponse),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getById(id: string, actor: AuthUser): Promise<UserResponseDTO> {
    this.assertCanAccess(id, actor);
    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return toUserResponse(user);
  }

  async update(id: string, input: UpdateUserInput, actor: AuthUser): Promise<UserResponseDTO> {
    this.assertCanAccess(id, actor);

    if (input.email) {
      const existing = await this.users.findByEmail(input.email);
      if (existing && existing.id !== id) {
        throw new ConflictError('Email already in use');
      }
    }

    const passwordHash = input.password ? await hashPassword(input.password) : undefined;
    const user = await this.users.update(id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(passwordHash ? { passwordHash } : {}),
    });

    return toUserResponse(user);
  }

  async remove(id: string, actor: AuthUser): Promise<UserResponseDTO> {
    if (id === actor.id) {
      throw new BadRequestError('You cannot delete your own account');
    }
    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return toUserResponse(await this.users.delete(id));
  }

  private assertCanAccess(id: string, actor: AuthUser): void {
    if (!actor.roles.includes('ADMIN') && actor.id !== id) {
      throw new ForbiddenError('You can only access your own user profile');
    }
  }
}

export const userService = new UserService(userRepository);
