import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../../common/errors/AppError.js';
import { toUserEntity } from '../../users/user.entity.js';

/** Guard system ADMIN (toàn hệ thống, khác org_members.role). */
export const isAdmin: RequestHandler = (req, _res, next) => {
  if (!req.user) {
    next(new UnauthorizedError());
    return;
  }
  if (!toUserEntity(req.user).isAdmin) {
    next(new ForbiddenError('Required system role: ADMIN'));
    return;
  }
  next();
};
