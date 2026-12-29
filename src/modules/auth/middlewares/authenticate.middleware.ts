import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../../../common/errors/AppError.js';
import { verifyAccessToken } from '../../../common/utils/token.js';
import type { UserRepository } from '../../users/index.js';

export function authenticate(userRepository: UserRepository): RequestHandler {
  return async (req, _res, next) => {
    try {
      const header = req.header('authorization');
      if (!header || !header.startsWith('Bearer ')) {
        throw new UnauthorizedError('Missing or invalid Authorization header');
      }

      const token = header.slice('Bearer '.length).trim();
      const payload = verifyAccessToken(token);

      const user = await userRepository.findById(payload.sub);
      if (!user) {
        throw new UnauthorizedError('Account no longer exists');
      }
      if (user.status !== 'ACTIVE') {
        throw new UnauthorizedError('Account is suspended');
      }

      // Luôn lấy role mới nhất từ DB (user_roles) thay vì tin payload trong JWT.
      req.user = {
        id: user.id,
        email: user.email,
        roles: user.userRoles.map((ur) => ur.role.code),
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
