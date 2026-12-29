import type { RoleCode, UserStatus } from '@prisma/client';
import { z } from 'zod';
import type { UserWithRoles } from './user.repository.js';

export const userIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const userListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().toLowerCase().email().max(255).optional(),
    password: z.string().min(8).max(128).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export type UserIdParams = z.infer<typeof userIdParamsSchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export interface UserResponseDTO {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  roles: RoleCode[];
  createdAt: Date;
  updatedAt: Date;
}

/** Mapper: không bao giờ trả passwordHash ra ngoài. */
export function toUserResponse(user: UserWithRoles): UserResponseDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    status: user.status,
    roles: user.userRoles.map((ur) => ur.role.code),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
