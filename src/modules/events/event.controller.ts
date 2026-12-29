import type { Request, Response } from 'express';
import { asyncHandler } from '../../common/middlewares/asyncHandler.js';
import { getActor } from '../../common/utils/request.js';
import { sendSuccess } from '../../common/utils/response.js';
import {
  type CreateEventInput,
  type CreateTicketTypeInput,
  type EventIdParams,
  type EventListQuery,
  type ReviewEventInput,
  type UpdateEventInput,
} from './event.dto.js';
import { eventService } from './event.service.js';

export const eventController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await eventService.list(req.validated.query as EventListQuery);
    sendSuccess(res, result);
  }),

  listMine: asyncHandler(async (req: Request, res: Response) => {
    const result = await eventService.listMine(getActor(req));
    sendSuccess(res, result);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as EventIdParams;
    const result = await eventService.getById(id, req.user);
    sendSuccess(res, result);
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const result = await eventService.create(req.validated.body as CreateEventInput, getActor(req));
    sendSuccess(res, result, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as EventIdParams;
    const result = await eventService.update(id, req.validated.body as UpdateEventInput, getActor(req));
    sendSuccess(res, result);
  }),

  createTicketType: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as EventIdParams;
    const result = await eventService.createTicketType(id, req.validated.body as CreateTicketTypeInput, getActor(req));
    sendSuccess(res, result, 201);
  }),

  review: asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validated.params as EventIdParams;
    const result = await eventService.review(id, req.validated.body as ReviewEventInput, getActor(req));
    sendSuccess(res, result);
  }),
};
