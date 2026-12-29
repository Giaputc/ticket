import type { RoleCode } from '@prisma/client';
import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../../common/errors/AppError.js';

export function authorize(...roles: RoleCode[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!roles.some((role) => req.user?.roles.includes(role))) {
      next(new ForbiddenError(`Required role: ${roles.join(' or ')}`));
      return;
    }
    next();
  };
}
