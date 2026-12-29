import { Router } from 'express';
import { authenticate } from '../../common/middlewares/authenticate.middleware.js';
import { authorize } from '../../common/middlewares/authorize.middleware.js';
import { validate } from '../../common/middlewares/validate.js';
import { adminUserController } from './admin.controller.js';
import { ROLES } from './domain/index.js';
import { updateUserRolesSchema, updateUserStatusSchema, userIdParamsSchema } from './user.dto.js';

/** Nhóm route quản trị tài khoản (đối xứng với /api/v1/admin/events). */
export const adminUserRouter = Router();

adminUserRouter.use(authenticate, authorize(ROLES.ADMIN));

adminUserRouter.patch(
  '/:id/status',
  validate({ params: userIdParamsSchema, body: updateUserStatusSchema }),
  adminUserController.updateStatus,
);
adminUserRouter.put(
  '/:id/roles',
  validate({ params: userIdParamsSchema, body: updateUserRolesSchema }),
  adminUserController.updateRoles,
);
