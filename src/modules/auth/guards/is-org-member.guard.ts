import type { OrgRole } from '@prisma/client';
import type { RequestHandler } from 'express';
import { BadRequestError, UnauthorizedError } from '../../../common/errors/AppError.js';
import { ORG_ROLES } from '../../organizations/org-member.entity.js';
import { organizationService } from '../../organizations/organization.service.js';

/**
 * Guard kiểm tra thành viên tổ chức: lấy orgId từ :orgId hoặc body.organizationId,
 * kiểm tra role >= minimum (MEMBER / ADMIN / OWNER) và gắn req.orgMember.
 */
export function isOrgMember(minimum: OrgRole = ORG_ROLES.MEMBER): RequestHandler {
  return (req, _res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }
      const orgId =
        (typeof req.params?.orgId === 'string' && req.params.orgId) ||
        (typeof (req.body as { organizationId?: unknown })?.organizationId === 'string'
          ? ((req.body as { organizationId: string }).organizationId)
          : undefined);
      if (!orgId) {
        throw new BadRequestError('organizationId is required');
      }
      req.orgMember = organizationService.assertMembership(req.user, orgId, minimum);
      next();
    } catch (error) {
      next(error);
    }
  };
}
