import type { RequestHandler } from 'express';
import { Router } from 'express';
import { validate } from '../../common/middlewares/validate.js';
import { authenticate } from '../auth/middlewares/authenticate.middleware.js';
import { authorize } from '../auth/middlewares/authorize.middleware.js';
import { userRepository } from '../users/index.js';
import { eventController } from './event.controller.js';
import {
  createEventSchema,
  createTicketTypeSchema,
  eventIdParamsSchema,
  eventListQuerySchema,
  reviewEventSchema,
  updateEventSchema,
} from './event.dto.js';

const requireAuth = authenticate(userRepository);

/** Cho phép xem công khai nhưng vẫn nhận diện organizer/admin nếu có gửi Bearer token. */
const optionalAuthenticate: RequestHandler = (req, res, next) => {
  if (!req.header('authorization')) {
    next();
    return;
  }
  requireAuth(req, res, next);
};

export const eventRouter = Router();

eventRouter.get('/', validate({ query: eventListQuerySchema }), eventController.list);
eventRouter.get('/mine', requireAuth, authorize('ORGANIZER'), eventController.listMine);
eventRouter.get('/:id', optionalAuthenticate, validate({ params: eventIdParamsSchema }), eventController.getById);
eventRouter.post('/', requireAuth, authorize('ORGANIZER'), validate({ body: createEventSchema }), eventController.create);
eventRouter.patch(
  '/:id',
  requireAuth,
  validate({ params: eventIdParamsSchema, body: updateEventSchema }),
  eventController.update,
);
eventRouter.post(
  '/:id/ticket-types',
  requireAuth,
  validate({ params: eventIdParamsSchema, body: createTicketTypeSchema }),
  eventController.createTicketType,
);

export const adminEventRouter = Router();

adminEventRouter.patch(
  '/:id/review',
  requireAuth,
  authorize('ADMIN'),
  validate({ params: eventIdParamsSchema, body: reviewEventSchema }),
  eventController.review,
);
