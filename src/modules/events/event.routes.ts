import type { RequestHandler } from 'express';
import { Router } from 'express';
import { authenticate } from '../../common/middlewares/authenticate.middleware.js';
import { authorize } from '../../common/middlewares/authorize.middleware.js';
import { validate } from '../../common/middlewares/validate.js';
import { ROLES } from '../users/index.js';
import { eventController } from './event.controller.js';
import {
  createEventSchema,
  createTicketTypeSchema,
  eventIdParamsSchema,
  eventListQuerySchema,
  reviewEventSchema,
  updateEventSchema,
} from './event.dto.js';

/** Cho phép xem công khai nhưng vẫn nhận diện organizer/admin nếu có gửi Bearer token. */
const optionalAuthenticate: RequestHandler = (req, res, next) => {
  if (!req.header('authorization')) {
    next();
    return;
  }
  authenticate(req, res, next);
};

export const eventRouter = Router();

eventRouter.get('/', validate({ query: eventListQuerySchema }), eventController.list);
eventRouter.get('/mine', authenticate, authorize(ROLES.ORGANIZER), eventController.listMine);
eventRouter.get('/:id', optionalAuthenticate, validate({ params: eventIdParamsSchema }), eventController.getById);
eventRouter.post('/', authenticate, authorize(ROLES.ORGANIZER), validate({ body: createEventSchema }), eventController.create);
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
  authorize(ROLES.ADMIN),
  validate({ params: eventIdParamsSchema, body: reviewEventSchema }),
  eventController.review,
);
