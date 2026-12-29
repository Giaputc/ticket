import { Router } from 'express';
import { authenticate } from '../auth/guards/authenticate.guard.js';
import { isAdmin } from '../auth/guards/is-admin.guard.js';
import { validate } from '../../common/middlewares/validate.js';
import { adminUserController } from './admin.controller.js';
import { updateUserRolesSchema, updateUserStatusSchema, userIdParamsSchema } from './user.dto.js';

/** Nhóm route quản trị Identity (đối xứng với /api/v1/admin/events). */
export const adminUserRouter = Router();

adminUserRouter.use(authenticate, isAdmin);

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
