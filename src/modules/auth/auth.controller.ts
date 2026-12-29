import type { Request, Response } from 'express';
import type { LoginInput, RefreshInput, RegisterInput } from './auth.dto.js';
import { asyncHandler } from '../../common/middlewares/asyncHandler.js';
import { authService } from './auth.service.js';
import { getActor } from '../../common/utils/request.js';
import { sendSuccess } from '../../common/utils/response.js';

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.register(req.validated.body as RegisterInput);
    sendSuccess(res, result, 201);
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.login(req.validated.body as LoginInput);
    sendSuccess(res, result);
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.refresh(req.validated.body as RefreshInput);
    sendSuccess(res, result);
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    await authService.logout(req.validated.body as RefreshInput);
    sendSuccess(res, { message: 'Logged out successfully' });
  }),

  me: asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.me(getActor(req).id);
    sendSuccess(res, user);
  }),
};
