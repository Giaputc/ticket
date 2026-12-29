import type { RequestHandler } from 'express';
import { Router } from 'express';
import { authenticate } from '../auth/guards/authenticate.guard.js';
import { isAdmin } from '../auth/guards/is-admin.guard.js';
import { isOrgMember } from '../auth/guards/is-org-member.guard.js';
import { validate } from '../../common/middlewares/validate.js';
import { ORG_ROLES } from '../organizations/index.js';
import { eventController } from './event.controller.js';
import {
  createEventSchema,
  createTicketTypeSchema,
  eventIdParamsSchema,
  eventListQuerySchema,
  reviewEventSchema,
  updateEventSchema,
} from './event.dto.js';

/** Cho phép xem công khai nhưng vẫn nhận diện thành viên/system admin nếu có Bearer token. */
const optionalAuthenticate: RequestHandler = (req, res, next) => {
  if (!req.header('authorization')) {
    next();
    return;
  }
  authenticate(req, res, next);
};

export const eventRouter = Router();

eventRouter.get('/', validate({ query: eventListQuerySchema }), eventController.list);
eventRouter.get('/mine', authenticate, eventController.listMine);
eventRouter.get('/:id', optionalAuthenticate, validate({ params: eventIdParamsSchema }), eventController.getById);
eventRouter.post(
  '/',
  authenticate,
  isOrgMember(ORG_ROLES.MEMBER),
  validate({ body: createEventSchema }),
  eventController.create,
);
eventRouter.patch(
  '/:id',
  authenticate,
  validate({ params: eventIdParamsSchema, body: updateEventSchema }),
  eventController.update,
);
eventRouter.post(
  '/:id/ticket-types',
  authenticate,
  validate({ params: eventIdParamsSchema, body: createTicketTypeSchema }),
  eventController.createTicketType,
);

export const adminEventRouter = Router();

adminEventRouter.patch(
  '/:id/review',
  authenticate,
  isAdmin,
  validate({ params: eventIdParamsSchema, body: reviewEventSchema }),
  eventController.review,
);
