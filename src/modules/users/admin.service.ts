import type { RoleCode } from '@prisma/client';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../common/errors/AppError.js';
import type { AuthUser } from '../../common/types/auth.js';
import { Admin, toUserEntities } from './domain/index.js';
import {
  toUserResponse,
  type UpdateUserRolesInput,
  type UpdateUserStatusInput,
  type UserListQuery,
  type UserResponseDTO,
} from './user.dto.js';
import { userRepository, type UserRepository } from './user.repository.js';

export interface PaginatedUsers {
  items: UserResponseDTO[];
  total: number;
  page: number;
  limit: number;
}

/** Nghiệp vụ riêng của thực thể ADMIN: quản trị tài khoản & phân quyền. */
export class AdminService {
  constructor(private readonly users: UserRepository) {}

  assertAdmin(actor: AuthUser): Admin {
    const admin = toUserEntities(actor).admin;
    if (!admin.canManageUsers()) {
      throw new ForbiddenError('Only ADMIN can perform this action');
    }
    return admin;
  }

  isAdmin(actor: AuthUser): boolean {
    return toUserEntities(actor).admin.isAdmin;
  }

  async listUsers(query: UserListQuery, actor: AuthUser): Promise<PaginatedUsers> {
    this.assertAdmin(actor);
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

  async deleteUser(id: string, actor: AuthUser): Promise<UserResponseDTO> {
    const admin = this.assertAdmin(actor);
    if (id === admin.id) {
      throw new BadRequestError('You cannot delete your own account');
    }
    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return toUserResponse(await this.users.delete(id));
  }

  async updateStatus(id: string, input: UpdateUserStatusInput, actor: AuthUser): Promise<UserResponseDTO> {
    this.assertAdmin(actor);
    if (id === actor.id) {
      throw new BadRequestError('You cannot change your own status');
    }
    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return toUserResponse(await this.users.setStatusAndRevokeTokens(id, input.status));
  }

  /** Admin cấp/thu hồi role ORGANIZER/ADMIN/CUSTOMER cho user khác. */
  async updateRoles(id: string, input: UpdateUserRolesInput, actor: AuthUser): Promise<UserResponseDTO> {
    this.assertAdmin(actor);
    if (id === actor.id) {
      throw new BadRequestError('You cannot change your own roles');
    }
    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    const codes = [...new Set(input.roles)] as RoleCode[];
    const roles = await this.users.findRolesByCodes(codes);
    if (roles.length !== codes.length) {
      throw new BadRequestError('Unknown role code');
    }
    return toUserResponse(await this.users.replaceRoles(id, roles.map((r) => r.id)));
  }
}

export const adminService = new AdminService(userRepository);
