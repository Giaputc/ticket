import type { Request, Response } from 'express';
import { asyncHandler } from '../../common/middlewares/asyncHandler.js';
import { getActor } from '../../common/utils/request.js';
import { sendSuccess } from '../../common/utils/response.js';
import type { UpdateCustomerInput } from './customer.dto.js';
import { customerService } from './customer.service.js';

export const customerController = {
  getMe: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await customerService.getMe(getActor(req)));
  }),

  updateMe: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await customerService.updateMe(getActor(req), req.validated.body as UpdateCustomerInput));
  }),
};
