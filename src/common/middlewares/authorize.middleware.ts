import type { RoleCode } from '@prisma/client';
import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError.js';
import { hasAnyRole } from '../../modules/users/domain/roles.js';

/** RBAC dựa trên roles của thực thể người dùng đã được authenticate nạp từ DB. */
export function authorize(...roles: RoleCode[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!hasAnyRole(req.user.roles, roles)) {
      next(new ForbiddenError(`Required role: ${roles.join(' or ')}`));
      return;
    }
    next();
  };
}
