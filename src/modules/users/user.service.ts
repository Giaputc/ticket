import { ConflictError, ForbiddenError, NotFoundError } from '../../common/errors/AppError.js';
import type { AuthUser } from '../../common/types/auth.js';
import { hashPassword } from '../../common/utils/password.js';
import { toUserEntitiesFromRecord, toUserEntities } from './domain/index.js';
import { toUserResponse, type UpdateUserInput, type UserResponseDTO } from './user.dto.js';
import { userRepository, type UserRepository } from './user.repository.js';

/** Nghiệp vụ chung của tài khoản: tự xem/sửa profile + tra cứu danh tính cho middleware. */
export class UserService {
  constructor(private readonly users: UserRepository) {}

  async findPrincipalById(id: string): Promise<AuthUser | null> {
    const user = await this.users.findById(id);
    return user ? toUserEntitiesFromRecord(user) : null;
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

  private assertCanAccess(id: string, actor: AuthUser): void {
    if (!toUserEntities(actor).admin.canManageUsers() && actor.id !== id) {
      throw new ForbiddenError('You can only access your own user profile');
    }
  }
}

export const userService = new UserService(userRepository);

/** Điểm truy cập duy nhất để middleware nạp danh tính từ module users. */
export function findPrincipalById(id: string): Promise<AuthUser | null> {
  return userService.findPrincipalById(id);
}
