import type { Request, Response } from 'express';
import type {
  CreateTaskInput,
  TaskIdParams,
  TaskListQuery,
  UpdateTaskInput,
} from './task.dto.js';
import { asyncHandler } from '../../common/middlewares/asyncHandler.js';
import { taskService } from './task.service.js';
import { getActor } from '../../common/utils/request.js';
import { sendSuccess } from '../../common/utils/response.js';

export const taskController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const result = await taskService.create(req.validated.body as CreateTaskInput, getActor(req));
    sendSuccess(res, result, 201);
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await taskService.list(req.validated.query as TaskListQuery, getActor(req));
    sendSuccess(res, result);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as TaskIdParams;
    const result = await taskService.getById(id, getActor(req));
    sendSuccess(res, result);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as TaskIdParams;
    const result = await taskService.update(id, req.validated.body as UpdateTaskInput, getActor(req));
    sendSuccess(res, result);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as TaskIdParams;
    const result = await taskService.remove(id, getActor(req));
    sendSuccess(res, result);
  }),

  stats: asyncHandler(async (req: Request, res: Response) => {
    const result = await taskService.getStats(getActor(req));
    sendSuccess(res, result);
  }),
};
