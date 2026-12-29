import type { OrgRole } from '@prisma/client';
import { z } from 'zod';
import { ORG_ROLES } from './org-member.entity.js';
import type { OrganizationWithMembers } from './organization.repository.js';

const orgRoleSchema = z.enum([ORG_ROLES.OWNER, ORG_ROLES.ADMIN, ORG_ROLES.MEMBER]);
const planSchema = z.enum(['FREE', 'PRO', 'ENTERPRISE']);

export const organizationIdParamsSchema = z.object({ orgId: z.string().uuid() });
export const orgMemberParamsSchema = z.object({ orgId: z.string().uuid(), userId: z.string().uuid() });
export const organizationListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(150),
  taxCode: z.string().trim().max(50).nullish(),
  plan: planSchema.default('FREE'),
});

export const updateOrganizationSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    taxCode: z.string().trim().max(50).nullish(),
    plan: planSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'At least one field must be provided' });

export const addOrgMemberSchema = z.object({
  userId: z.string().uuid(),
  role: orgRoleSchema.default(ORG_ROLES.MEMBER),
});

export const updateOrgMemberRoleSchema = z.object({ role: orgRoleSchema });

export type OrganizationIdParams = z.infer<typeof organizationIdParamsSchema>;
export type OrgMemberParams = z.infer<typeof orgMemberParamsSchema>;
export type OrganizationListQuery = z.infer<typeof organizationListQuerySchema>;
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type AddOrgMemberInput = z.infer<typeof addOrgMemberSchema>;
export type UpdateOrgMemberRoleInput = z.infer<typeof updateOrgMemberRoleSchema>;

export interface OrgMemberResponseDTO {
  userId: string;
  name: string;
  email: string;
  role: OrgRole;
  createdAt: Date;
}

export interface OrganizationResponseDTO {
  id: string;
  name: string;
  taxCode: string | null;
  plan: string;
  members: OrgMemberResponseDTO[];
  createdAt: Date;
  updatedAt: Date;
}

export function toOrganizationResponse(org: OrganizationWithMembers): OrganizationResponseDTO {
  return {
    id: org.id,
    name: org.name,
    taxCode: org.taxCode,
    plan: org.plan,
    members: org.members.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      createdAt: m.createdAt,
    })),
    createdAt: org.createdAt,
    updatedAt: org.updatedAt,
  };
}
