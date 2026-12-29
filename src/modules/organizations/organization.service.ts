import type { OrgRole } from '@prisma/client';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../common/errors/AppError.js';
import type { AuthUser } from '../../common/types/auth.js';
import { userRepository } from '../users/user.repository.js';
import { toUserEntity } from '../users/user.entity.js';
import { OrgMemberEntity, ORG_ROLES, hasOrgRoleRank } from './org-member.entity.js';
import { OrganizationEntity } from './organization.entity.js';
import {
  toOrganizationResponse,
  type AddOrgMemberInput,
  type CreateOrganizationInput,
  type OrganizationListQuery,
  type OrganizationResponseDTO,
  type UpdateOrganizationInput,
  type UpdateOrgMemberRoleInput,
} from './organization.dto.js';
import { organizationRepository, type OrganizationRepository } from './organization.repository.js';

export interface PaginatedOrganizations {
  items: OrganizationResponseDTO[];
  total: number;
  page: number;
  limit: number;
}

/** Nghiệp vụ Tổ chức & thành viên; đồng thời là nguồn policy cho module events. */
export class OrganizationService {
  constructor(private readonly organizations: OrganizationRepository) {}

  /** Kiểm tra membership với mức tối thiểu; system ADMIN được override. */
  assertMembership(actor: AuthUser, orgId: string, minimum: OrgRole = ORG_ROLES.MEMBER): OrgMemberEntity {
    const user = toUserEntity(actor);
    if (user.isAdmin) {
      return new OrgMemberEntity(orgId, user.id, ORG_ROLES.OWNER);
    }
    const membership = user.membershipIn(orgId);
    if (!membership || !hasOrgRoleRank(membership.role, minimum)) {
      throw new ForbiddenError(`Requires organization role ${minimum} or higher`);
    }
    return new OrgMemberEntity(orgId, user.id, membership.role);
  }

  canManageEvents(actor: AuthUser, orgId: string): boolean {
    return toUserEntity(actor).isAdmin || toUserEntity(actor).belongsToOrg(orgId, ORG_ROLES.MEMBER);
  }

  assertCanManageEvents(actor: AuthUser, orgId: string): OrgMemberEntity {
    return this.assertMembership(actor, orgId, ORG_ROLES.MEMBER);
  }

  async create(input: CreateOrganizationInput, actor: AuthUser): Promise<OrganizationResponseDTO> {
    const org = await this.organizations.create({ ...input, ownerId: actor.id });
    return toOrganizationResponse(org);
  }

  async list(query: OrganizationListQuery): Promise<PaginatedOrganizations> {
    const [items, total] = await Promise.all([
      this.organizations.findMany((query.page - 1) * query.limit, query.limit),
      this.organizations.count(),
    ]);
    return { items: items.map(toOrganizationResponse), total, page: query.page, limit: query.limit };
  }

  async listMine(actor: AuthUser): Promise<OrganizationResponseDTO[]> {
    const orgs = await this.organizations.findByMember(actor.id);
    return orgs.map(toOrganizationResponse);
  }

  async getById(id: string, actor?: AuthUser): Promise<OrganizationResponseDTO> {
    const org = await this.organizations.findById(id);
    if (!org) {
      throw new NotFoundError('Organization not found');
    }
    if (actor && !this.canManageEvents(actor, id)) {
      throw new ForbiddenError('You are not a member of this organization');
    }
    return toOrganizationResponse(org);
  }

  async update(id: string, input: UpdateOrganizationInput, actor: AuthUser): Promise<OrganizationResponseDTO> {
    this.assertMembership(actor, id, ORG_ROLES.ADMIN);
    const org = await this.organizations.update(id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.taxCode !== undefined ? { taxCode: input.taxCode } : {}),
      ...(input.plan !== undefined ? { plan: input.plan } : {}),
    });
    return toOrganizationResponse(org);
  }

  async delete(id: string, actor: AuthUser): Promise<OrganizationResponseDTO> {
    this.assertMembership(actor, id, ORG_ROLES.OWNER);
    return toOrganizationResponse(await this.organizations.delete(id));
  }

  async addMember(orgId: string, input: AddOrgMemberInput, actor: AuthUser): Promise<OrganizationResponseDTO> {
    const caller = this.assertMembership(actor, orgId, ORG_ROLES.ADMIN);
    if (input.role === ORG_ROLES.OWNER && !caller.canDeleteOrganization()) {
      throw new ForbiddenError('Only OWNER can grant OWNER role');
    }
    const target = await userRepository.findById(input.userId);
    if (!target) {
      throw new NotFoundError('User not found');
    }
    await this.organizations.upsertMember(orgId, input.userId, input.role);
    return toOrganizationResponse((await this.organizations.findById(orgId))!);
  }

  async updateMemberRole(
    orgId: string,
    userId: string,
    input: UpdateOrgMemberRoleInput,
    actor: AuthUser,
  ): Promise<OrganizationResponseDTO> {
    const caller = this.assertMembership(actor, orgId, ORG_ROLES.ADMIN);
    const existing = await this.organizations.findMember(orgId, userId);
    if (!existing) {
      throw new NotFoundError('Organization member not found');
    }
    if (input.role === ORG_ROLES.OWNER && !caller.canDeleteOrganization()) {
      throw new ForbiddenError('Only OWNER can grant OWNER role');
    }
    if (existing.role === ORG_ROLES.OWNER && input.role !== ORG_ROLES.OWNER) {
      await this.assertNotLastOwner(orgId);
    }
    await this.organizations.upsertMember(orgId, userId, input.role);
    return toOrganizationResponse((await this.organizations.findById(orgId))!);
  }

  async removeMember(orgId: string, userId: string, actor: AuthUser): Promise<OrganizationResponseDTO> {
    this.assertMembership(actor, orgId, ORG_ROLES.ADMIN);
    const existing = await this.organizations.findMember(orgId, userId);
    if (!existing) {
      throw new NotFoundError('Organization member not found');
    }
    if (existing.role === ORG_ROLES.OWNER) {
      await this.assertNotLastOwner(orgId);
    }
    await this.organizations.deleteMember(orgId, userId);
    return toOrganizationResponse((await this.organizations.findById(orgId))!);
  }

  /** Ví dụ dùng entity OrganizationEntity (tách biệt lớp nghiệp vụ & dữ liệu). */
  toOrganizationEntity(org: { id: string; name: string; taxCode: string | null; plan: string }): OrganizationEntity {
    return new OrganizationEntity(org.id, org.name, org.taxCode, org.plan);
  }

  private async assertNotLastOwner(orgId: string): Promise<void> {
    if ((await this.organizations.countOwners(orgId)) <= 1) {
      throw new BadRequestError('Organization must have at least one OWNER');
    }
  }
}

export const organizationService = new OrganizationService(organizationRepository);
