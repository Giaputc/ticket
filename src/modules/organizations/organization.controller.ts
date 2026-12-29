import type { Request, Response } from 'express';
import { asyncHandler } from '../../common/middlewares/asyncHandler.js';
import { getActor } from '../../common/utils/request.js';
import { sendSuccess } from '../../common/utils/response.js';
import {
  type AddOrgMemberInput,
  type CreateOrganizationInput,
  type OrganizationIdParams,
  type OrganizationListQuery,
  type OrgMemberParams,
  type UpdateOrganizationInput,
  type UpdateOrgMemberRoleInput,
} from './organization.dto.js';
import { organizationService } from './organization.service.js';

export const organizationController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await organizationService.list(req.validated.query as OrganizationListQuery);
    sendSuccess(res, result);
  }),

  listMine: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await organizationService.listMine(getActor(req)));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const { orgId } = req.validated.params as OrganizationIdParams;
    sendSuccess(res, await organizationService.getById(orgId, req.user));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await organizationService.create(req.validated.body as CreateOrganizationInput, getActor(req)), 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const { orgId } = req.validated.params as OrganizationIdParams;
    sendSuccess(
      res,
      await organizationService.update(orgId, req.validated.body as UpdateOrganizationInput, getActor(req)),
    );
  }),

  delete: asyncHandler(async (req: Request, res: Response) => {
    const { orgId } = req.validated.params as OrganizationIdParams;
    sendSuccess(res, await organizationService.delete(orgId, getActor(req)));
  }),

  addMember: asyncHandler(async (req: Request, res: Response) => {
    const { orgId } = req.validated.params as OrganizationIdParams;
    sendSuccess(
      res,
      await organizationService.addMember(orgId, req.validated.body as AddOrgMemberInput, getActor(req)),
    );
  }),

  updateMemberRole: asyncHandler(async (req: Request, res: Response) => {
    const { orgId, userId } = req.validated.params as OrgMemberParams;
    sendSuccess(
      res,
      await organizationService.updateMemberRole(
        orgId,
        userId,
        req.validated.body as UpdateOrgMemberRoleInput,
        getActor(req),
      ),
    );
  }),

  removeMember: asyncHandler(async (req: Request, res: Response) => {
    const { orgId, userId } = req.validated.params as OrgMemberParams;
    sendSuccess(res, await organizationService.removeMember(orgId, userId, getActor(req)));
  }),
};
