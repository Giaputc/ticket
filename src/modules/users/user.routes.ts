import { Router } from 'express';
import { authenticate } from '../auth/guards/authenticate.guard.js';
import { isAdmin } from '../auth/guards/is-admin.guard.js';
import { validate } from '../../common/middlewares/validate.js';
import { userController } from './user.controller.js';
import { updateUserSchema, userIdParamsSchema, userListQuerySchema } from './user.dto.js';

export const userRouter = Router();

userRouter.use(authenticate);

userRouter.get('/', isAdmin, validate({ query: userListQuerySchema }), userController.list);
userRouter.get('/:id', validate({ params: userIdParamsSchema }), userController.getById);
userRouter.patch(
  '/:id',
  validate({ params: userIdParamsSchema, body: updateUserSchema }),
  userController.update,
);
userRouter.delete('/:id', isAdmin, validate({ params: userIdParamsSchema }), userController.remove);
