import { Router } from 'express';
import { userController } from './user.controller.js';
import { updateUserSchema, userIdParamsSchema, userListQuerySchema } from './user.dto.js';
import { authenticate } from '../auth/middlewares/authenticate.middleware.js';
import { authorize } from '../auth/middlewares/authorize.middleware.js';
import { validate } from '../../common/middlewares/validate.js';
import { userRepository } from './user.repository.js';

export const userRouter = Router();

userRouter.use(authenticate(userRepository));

userRouter.get('/', authorize('ADMIN'), validate({ query: userListQuerySchema }), userController.list);
userRouter.get('/:id', validate({ params: userIdParamsSchema }), userController.getById);
userRouter.patch(
  '/:id',
  validate({ params: userIdParamsSchema, body: updateUserSchema }),
  userController.update,
);
userRouter.delete(
  '/:id',
  authorize('ADMIN'),
  validate({ params: userIdParamsSchema }),
  userController.remove,
);
