import { Router } from 'express';
import { authenticate } from '../../common/middlewares/authenticate.middleware.js';
import { authorize } from '../../common/middlewares/authorize.middleware.js';
import { validate } from '../../common/middlewares/validate.js';
import { userController } from './user.controller.js';
import { ROLES } from './domain/index.js';
import { updateUserSchema, userIdParamsSchema, userListQuerySchema } from './user.dto.js';

export const userRouter = Router();

userRouter.use(authenticate);

userRouter.get('/', authorize(ROLES.ADMIN), validate({ query: userListQuerySchema }), userController.list);
userRouter.get('/:id', validate({ params: userIdParamsSchema }), userController.getById);
userRouter.patch(
  '/:id',
  validate({ params: userIdParamsSchema, body: updateUserSchema }),
  userController.update,
);
userRouter.delete('/:id', authorize(ROLES.ADMIN), validate({ params: userIdParamsSchema }), userController.remove);
