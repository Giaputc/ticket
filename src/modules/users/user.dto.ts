import type { OrgRole, RoleCode, UserStatus } from '@prisma/client';
import { z } from 'zod';
import type { UserWithRelations } from './user.repository.js';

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

export const updateUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

/** System role: hiện chỉ ADMIN; tổ chức dùng org_members.role riêng. */
export const updateUserRolesSchema = z.object({
  roles: z.array(z.enum(['ADMIN'])).max(1),
});

export type UserIdParams = z.infer<typeof userIdParamsSchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type UpdateUserRolesInput = z.infer<typeof updateUserRolesSchema>;

export interface UserResponseDTO {
  id: string;
  email: string;
  name: string;
  status: UserStatus;
  roles: RoleCode[];
  orgMemberships: Array<{ organizationId: string; role: OrgRole }>;
  customerId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Mapper: không bao giờ trả passwordHash ra ngoài. */
export function toUserResponse(user: UserWithRelations): UserResponseDTO {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    status: user.status,
    roles: user.userRoles.map((ur) => ur.role.code),
    orgMemberships: user.orgMemberships,
    customerId: user.customerProfile?.id ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}
