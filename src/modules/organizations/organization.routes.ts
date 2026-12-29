import type { RequestHandler } from 'express';
import { Router } from 'express';
import { authenticate } from '../auth/guards/authenticate.guard.js';
import { isOrgMember } from '../auth/guards/is-org-member.guard.js';
import { validate } from '../../common/middlewares/validate.js';
import { organizationController } from './organization.controller.js';
import {
  addOrgMemberSchema,
  createOrganizationSchema,
  organizationIdParamsSchema,
  organizationListQuerySchema,
  orgMemberParamsSchema,
  updateOrganizationSchema,
  updateOrgMemberRoleSchema,
} from './organization.dto.js';
import { ORG_ROLES } from './org-member.entity.js';

const optionalAuthenticate: RequestHandler = (req, res, next) => {
  if (!req.header('authorization')) {
    next();
    return;
  }
  authenticate(req, res, next);
};

export const organizationRouter = Router();

organizationRouter.get('/', validate({ query: organizationListQuerySchema }), organizationController.list);
organizationRouter.get('/mine', authenticate, organizationController.listMine);
organizationRouter.get(
  '/:orgId',
  optionalAuthenticate,
  validate({ params: organizationIdParamsSchema }),
  organizationController.getById,
);
organizationRouter.post('/', authenticate, validate({ body: createOrganizationSchema }), organizationController.create);
organizationRouter.patch(
  '/:orgId',
  authenticate,
  isOrgMember(ORG_ROLES.ADMIN),
  validate({ params: organizationIdParamsSchema, body: updateOrganizationSchema }),
  organizationController.update,
);
organizationRouter.delete(
  '/:orgId',
  authenticate,
  isOrgMember(ORG_ROLES.OWNER),
  validate({ params: organizationIdParamsSchema }),
  organizationController.delete,
);

organizationRouter.post(
  '/:orgId/members',
  authenticate,
  isOrgMember(ORG_ROLES.ADMIN),
  validate({ params: organizationIdParamsSchema, body: addOrgMemberSchema }),
  organizationController.addMember,
);
organizationRouter.patch(
  '/:orgId/members/:userId',
  authenticate,
  isOrgMember(ORG_ROLES.ADMIN),
  validate({ params: orgMemberParamsSchema, body: updateOrgMemberRoleSchema }),
  organizationController.updateMemberRole,
);
organizationRouter.delete(
  '/:orgId/members/:userId',
  authenticate,
  isOrgMember(ORG_ROLES.ADMIN),
  validate({ params: orgMemberParamsSchema }),
  organizationController.removeMember,
);
