import type { Request, Response } from 'express';
import { asyncHandler } from '../../common/middlewares/asyncHandler.js';
import { getActor } from '../../common/utils/request.js';
import { sendSuccess } from '../../common/utils/response.js';
import { adminService } from './admin.service.js';
import type { UpdateUserInput, UserIdParams, UserListQuery } from './user.dto.js';
import { userService } from './user.service.js';

export const userController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminService.listUsers(req.validated.query as UserListQuery, getActor(req));
    sendSuccess(res, result);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as UserIdParams;
    const result = await userService.getById(id, getActor(req));
    sendSuccess(res, result);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as UserIdParams;
    const result = await userService.update(id, req.validated.body as UpdateUserInput, getActor(req));
    sendSuccess(res, result);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as UserIdParams;
    const result = await adminService.deleteUser(id, getActor(req));
    sendSuccess(res, result);
  }),
};
