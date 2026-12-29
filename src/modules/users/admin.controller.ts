import type { Request, Response } from 'express';
import { asyncHandler } from '../../common/middlewares/asyncHandler.js';
import { getActor } from '../../common/utils/request.js';
import { sendSuccess } from '../../common/utils/response.js';
import { adminService } from './admin.service.js';
import type { UpdateUserRolesInput, UpdateUserStatusInput, UserIdParams } from './user.dto.js';

export const adminUserController = {
  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as UserIdParams;
    const result = await adminService.updateStatus(id, req.validated.body as UpdateUserStatusInput, getActor(req));
    sendSuccess(res, result);
  }),

  updateRoles: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as UserIdParams;
    const result = await adminService.updateRoles(id, req.validated.body as UpdateUserRolesInput, getActor(req));
    sendSuccess(res, result);
  }),
};
